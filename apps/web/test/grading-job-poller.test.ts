import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { PRICING_TIERS } from '@writebuddy/contracts'
import {
  GRADING_POLL_BACKOFF_MS,
  GradingJobFailedError,
  GradingRequestError,
  GradingStatusUnknownError,
  QuotaExceededError,
  parseQuotaHeaders,
  throwSubmitHttpError,
  submitAndPollJob,
  unwrapGradingResult,
} from '../src/app/grading-job-poller.ts'

describe('grading-job-poller', () => {
  it('sends Idempotency-Key and returns immediately on HTTP 200 with 0 poll calls and quota headers', async () => {
    const calls: Array<{ url: string; method?: string; idempotencyKey?: string }> = []

    const res = await submitAndPollJob<{ overallBand: number }>({
      apiBaseUrl: 'https://api.writebuddy.io.vn',
      submitPath: '/grading',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ essay: { content: 'hello' } }),
      getAuthHeaders: async () => ({ Authorization: 'Bearer tok' }),
      extractSyncResult: unwrapGradingResult,
      extractJobResult: unwrapGradingResult,
      fetchImpl: async (input, init) => {
        const headers = (init?.headers ?? {}) as Record<string, string>
        calls.push({ url: String(input), method: init?.method, idempotencyKey: headers['Idempotency-Key'] })
        return new Response(JSON.stringify({ status: 'completed', result: { overallBand: 7.5 } }), {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
            'X-RateLimit-Remaining': '2',
            'X-RateLimit-Reset': '2026-12-21T00:00:00.000Z',
          },
        })
      },
    })

    assert.equal(calls.length, 1)
    assert.equal(calls[0].method, 'POST')
    assert.ok(calls[0].idempotencyKey && calls[0].idempotencyKey.length >= 16)
    assert.equal(res.data.overallBand, 7.5)
    assert.equal(res.quota?.remaining, 2)
    assert.equal(res.quota?.resetAt, '2026-12-21T00:00:00.000Z')
  })

  it('polls GET /grading/jobs/:id with 1.5s -> 3s -> 5s backoff on HTTP 202 and tolerates up to 3 transient errors', async () => {
    assert.deepEqual(GRADING_POLL_BACKOFF_MS, [1500, 3000, 5000])
    const sleeps: number[] = []
    let pollAttempt = 0
    let nowMs = 0

    const res = await submitAndPollJob<{ overallBand: number }>({
      apiBaseUrl: 'https://api.writebuddy.io.vn',
      submitPath: '/grading',
      getAuthHeaders: async () => ({ Authorization: 'Bearer tok' }),
      extractJobResult: unwrapGradingResult,
      now: () => nowMs,
      sleep: async (ms) => {
        sleeps.push(ms)
        nowMs += ms
      },
      fetchImpl: async (input, init) => {
        if (init?.method === 'POST') {
          return new Response(JSON.stringify({ jobId: 'job_abc', status: 'queued' }), {
            status: 202,
            headers: { 'Content-Type': 'application/json', 'X-RateLimit-Remaining': '1' },
          })
        }
        assert.equal(String(input), 'https://api.writebuddy.io.vn/grading/jobs/job_abc')
        pollAttempt += 1
        if (pollAttempt === 1) return new Response(JSON.stringify({ jobId: 'job_abc', status: 'running' }), { status: 200 })
        if (pollAttempt === 2) throw new Error('Transient network blip')
        if (pollAttempt === 3) return new Response('Bad Gateway', { status: 502 })
        if (pollAttempt === 4) return new Response('Unavailable', { status: 503 })
        return new Response(
          JSON.stringify({ jobId: 'job_abc', kind: 'single', status: 'completed', result: { overallBand: 8.0 } }),
          { status: 200 },
        )
      },
    })

    assert.equal(res.data.overallBand, 8.0)
    assert.equal(res.jobId, 'job_abc')
    assert.equal(res.quota?.remaining, 1)
    assert.deepEqual(sleeps, [1500, 3000, 5000, 5000, 5000])
  })

  it('throws server error message when polled job transitions to failed', async () => {
    await assert.rejects(
      () =>
        submitAndPollJob({
          apiBaseUrl: 'https://api.writebuddy.io.vn',
          submitPath: '/grading',
          getAuthHeaders: async () => ({}),
          sleep: async () => {},
          fetchImpl: async (_url, init) => {
            if (init?.method === 'POST') {
              return new Response(JSON.stringify({ jobId: 'job_fail', status: 'queued' }), { status: 202 })
            }
            return new Response(
              JSON.stringify({
                jobId: 'job_fail',
                status: 'failed',
                errorCode: 'LLM_TIMEOUT',
                errorMessage: 'OpenAI request timed out',
              }),
              { status: 200 },
            )
          },
        }),
      /OpenAI request timed out/,
    )
  })

  it('preserves QuotaExceededError on HTTP 429 for QUOTA_EXCEEDED and DAILY_LIMIT_REACHED', async () => {
    for (const code of ['QUOTA_EXCEEDED', 'DAILY_LIMIT_REACHED']) {
      await assert.rejects(
        () =>
          submitAndPollJob({
            apiBaseUrl: 'https://api.writebuddy.io.vn',
            submitPath: '/grading',
            getAuthHeaders: async () => ({}),
            fetchImpl: async () =>
              new Response(JSON.stringify({ code, resetAt: '2026-12-21T00:00:00.000Z' }), { status: 429 }),
          }),
        (err: unknown) => err instanceof QuotaExceededError && err.resetAt === '2026-12-21T00:00:00.000Z',
      )
    }
  })

  it('supports all 4 endpoint response shapes (single, from_file, full_test, rewrite) on 200 and 202', async () => {
    const endpoints = [
      {
        path: '/grading',
        syncBody: { status: 'completed', result: { overallBand: 7.0 } },
        jobResult: { overallBand: 7.0 },
        extract: unwrapGradingResult<{ overallBand: number }>,
        check: (d: { overallBand: number }) => assert.equal(d.overallBand, 7.0),
      },
      {
        path: '/grading/from-file',
        syncBody: { status: 'completed', result: { overallBand: 6.5 } },
        jobResult: { overallBand: 6.5 },
        extract: unwrapGradingResult<{ overallBand: number }>,
        check: (d: { overallBand: number }) => assert.equal(d.overallBand, 6.5),
      },
      {
        path: '/grading/full-test',
        syncBody: { status: 'completed', task1Result: { overallBand: 6.5 }, task2Result: { overallBand: 7.5 } },
        jobResult: { status: 'completed', task1Result: { overallBand: 6.5 }, task2Result: { overallBand: 7.5 } },
        extract: (raw: unknown) => raw as { status: string; task2Result: { overallBand: number } },
        check: (d: { status: string; task2Result: { overallBand: number } }) => assert.equal(d.task2Result.overallBand, 7.5),
      },
      {
        path: '/grading/sub_1/rewrite',
        syncBody: { fullEssayRewrite: 'Rewritten essay', topicCollocations: [] },
        jobResult: { fullEssayRewrite: 'Rewritten essay', topicCollocations: [] },
        extract: (raw: unknown) => raw as { fullEssayRewrite: string },
        check: (d: { fullEssayRewrite: string }) => assert.equal(d.fullEssayRewrite, 'Rewritten essay'),
      },
    ]

    for (const ep of endpoints) {
      const syncOut = await submitAndPollJob({
        apiBaseUrl: 'https://api.writebuddy.io.vn',
        submitPath: ep.path,
        getAuthHeaders: async () => ({}),
        extractSyncResult: ep.extract as (b: unknown) => never,
        fetchImpl: async () => new Response(JSON.stringify(ep.syncBody), { status: 200 }),
      })
      ep.check(syncOut.data)

      const asyncOut = await submitAndPollJob({
        apiBaseUrl: 'https://api.writebuddy.io.vn',
        submitPath: ep.path,
        getAuthHeaders: async () => ({}),
        extractJobResult: ep.extract as (b: unknown) => never,
        sleep: async () => {},
        fetchImpl: async (_url, init) =>
          init?.method === 'POST'
            ? new Response(JSON.stringify({ jobId: 'j_ep', status: 'queued' }), { status: 202 })
            : new Response(JSON.stringify({ jobId: 'j_ep', status: 'completed', result: ep.jobResult }), { status: 200 }),
      })
      ep.check(asyncOut.data)
    }
  })
})

describe('grading-job-poller: outcome the learner is told', () => {
  const accepted = () => Response.json({ jobId: 'j1', status: 'queued' }, { status: 202 })
  const run = (
    respond: (method: string) => Response | Promise<Response>,
    extra: Partial<Parameters<typeof submitAndPollJob>[0]> = {},
  ) =>
    submitAndPollJob({
      apiBaseUrl: 'https://api.test',
      submitPath: '/grading',
      getAuthHeaders: async () => ({}),
      sleep: async () => {},
      fetchImpl: async (_url, init) => respond(init?.method ?? 'GET'),
      ...extra,
    })
  const afterAccept = (poll: () => Response, extra?: Parameters<typeof run>[1]) =>
    run((method) => (method === 'POST' ? accepted() : poll()), extra)

  for (const status of [400, 401, 403, 404]) {
    it(`treats ${status} while polling as unknown, because the job may still finish`, async () => {
      await assert.rejects(afterAccept(() => Response.json({ message: 'no' }, { status })), (err: unknown) => {
        assert.ok(err instanceof GradingStatusUnknownError)
        assert.ok(err.cause instanceof GradingRequestError)
        assert.equal(err.cause.status, status)
        return true
      })
    })
  }

  it('treats an unreadable answer from an accepting server as unknown', async () => {
    const unreadable: Array<Promise<unknown>> = [
      afterAccept(() => new Response('<html>', { status: 200 })),
      afterAccept(() => Response.json({ jobId: 'j1', status: 'surprise' })),
      run(() => new Response('<html>', { status: 202 })),
      run(() => Response.json({ status: 'queued' }, { status: 202 })),
      run(() => new Response('<html>', { status: 200 })),
      afterAccept(() => Response.json({ jobId: 'j1', status: 'completed', result: {} }), {
        extractJobResult: () => { throw new Error('bad result') },
      }),
    ]
    for (const attempt of unreadable) await assert.rejects(attempt, GradingStatusUnknownError)
  })

  it('treats a dropped submit request as unknown, because the essay may have arrived', async () => {
    await assert.rejects(run(() => { throw new TypeError('Failed to fetch') }), GradingStatusUnknownError)
  })

  it('does not call it unknown when nothing was sent or the server refused', async () => {
    let calls = 0
    const signedOut = new Error('no session')
    await assert.rejects(
      run(() => { calls += 1; return accepted() }, { getAuthHeaders: async () => { throw signedOut } }),
      signedOut,
    )
    assert.equal(calls, 0)
    for (const status of [400, 413, 422, 500]) {
      await assert.rejects(
        run(() => Response.json({}, { status })),
        (err: unknown) => err instanceof GradingRequestError && err.status === status,
      )
    }
  })

  it('still reports a failed job as failed', async () => {
    await assert.rejects(
      afterAccept(() => Response.json({ jobId: 'j1', status: 'failed', errorCode: 'X' })),
      GradingJobFailedError,
    )
  })

  it('reports a cancelled request as cancelled at every stage', async () => {
    const isAbort = (err: unknown) => (err as Error).name === 'AbortError'
    const duringSubmit = new AbortController()
    await assert.rejects(
      run(() => { duringSubmit.abort(); throw new TypeError('network') }, { signal: duringSubmit.signal }),
      isAbort,
    )
    const duringPoll = new AbortController()
    await assert.rejects(
      afterAccept(() => { duringPoll.abort(); throw new TypeError('network') }, { signal: duringPoll.signal }),
      isAbort,
    )
  })
})

describe('daily grading total', () => {
  const planTotal = PRICING_TIERS.free.dailyGradingLimit
  const cases: Array<[string, string | null, number]> = [
    ['the total the API sends', '50', 50],
    ['the plan total when the header is missing', null, planTotal],
    ['the plan total when the header is empty', '', planTotal],
    ['the plan total when the header is not a number', 'many', planTotal],
    ['the plan total when the header is zero', '0', planTotal],
    ['the plan total when the header is negative', '-5', planTotal],
    ['the plan total when the header is a fraction', '2.5', planTotal],
    ['the plan total when the header has trailing text', '50abc', planTotal],
  ]

  for (const [name, limit, total] of cases) {
    const headers: Record<string, string> = { 'X-RateLimit-Remaining': '1' }
    if (limit !== null) headers['X-RateLimit-Limit'] = limit

    it(`reads ${name} from a grading answer`, () => {
      assert.equal(parseQuotaHeaders(new Response(null, { headers }))?.total, total)
    })

    it(`carries ${name} on a used-up quota`, async () => {
      const refused = Response.json({ code: 'QUOTA_EXCEEDED', resetAt: 'x' }, { status: 429, headers })
      await assert.rejects(
        throwSubmitHttpError(refused, 'Grading failed'),
        (err: unknown) => err instanceof QuotaExceededError && err.total === total,
      )
    })
  }
})
