import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { UPLOAD_PRESIGN_MAX_BYTES } from '@writebuddy/contracts'
import { GradingRequestError, QuotaExceededError } from '../src/app/grading-job-poller.ts'
import {
  resolveUploadMimeType,
  submitFileGradingWithPresign,
} from '../src/app/r2-presigned-upload.ts'

const sampleEssay = {
  question: 'Some people believe technology isolates people.',
  task: 'task2' as const,
  type: 'agree or disagree' as const,
  questionId: 'q_42',
}

describe('r2-presigned-upload', () => {
  it('performs 200 presign -> direct PUT without Authorization -> JSON POST /grading/from-file + 202 poll', async () => {
    const authCalls: Array<{ url: string; method?: string; headers: Record<string, string>; body: unknown }> = []
    const directCalls: Array<{ url: string; method?: string; headers: Record<string, string> }> = []

    const file = new File([new Uint8Array(128)], 'essay.pdf', { type: 'application/pdf' })

    const res = await submitFileGradingWithPresign({
      apiBaseUrl: 'https://api.writebuddy.io.vn',
      essay: sampleEssay,
      file,
      getAuthHeaders: async () => ({ Authorization: 'Bearer secret-jwt' }),
      pollerOptions: { sleep: async () => {} },
      authFetchImpl: async (input, init) => {
        const url = String(input)
        const headers = (init?.headers ?? {}) as Record<string, string>
        authCalls.push({ url, method: init?.method, headers, body: init?.body })

        if (url.endsWith('/uploads/presign')) {
          return new Response(
            JSON.stringify({
              uploadUrl: 'https://r2.cloudflarestorage.com/bucket/tmp/u1/abc.pdf?X-Amz-Signature=xyz',
              objectKey: 'tmp/grading-uploads/u1/abc.pdf',
              expiresAt: '2026-12-20T03:00:00.000Z',
            }),
            { status: 200 },
          )
        }
        if (url.endsWith('/grading/from-file')) {
          return new Response(JSON.stringify({ jobId: 'job_file_1', status: 'queued' }), {
            status: 202,
            headers: { 'X-RateLimit-Remaining': '4' },
          })
        }
        return new Response(
          JSON.stringify({
            jobId: 'job_file_1',
            kind: 'from_file',
            status: 'completed',
            result: { overallBand: 7.5, essay: { ...sampleEssay, content: 'Extracted text' } },
          }),
          { status: 200 },
        )
      },
      directFetchImpl: async (input, init) => {
        const headers = (init?.headers ?? {}) as Record<string, string>
        directCalls.push({ url: String(input), method: init?.method, headers })
        return new Response(null, { status: 200 })
      },
    })

    // 1. Presign POST
    assert.equal(authCalls[0].url, 'https://api.writebuddy.io.vn/uploads/presign')
    assert.deepEqual(JSON.parse(String(authCalls[0].body)), {
      filename: 'essay.pdf',
      contentType: 'application/pdf',
      sizeBytes: 128,
    })

    // 2. Direct R2 PUT — strictly NO Authorization header
    assert.equal(directCalls.length, 1)
    assert.equal(directCalls[0].method, 'PUT')
    assert.equal(directCalls[0].headers['Content-Type'], 'application/pdf')
    assert.equal('Authorization' in directCalls[0].headers, false)
    assert.equal('authorization' in directCalls[0].headers, false)

    // 3. JSON POST /grading/from-file with r2UploadKey + Idempotency-Key
    assert.equal(authCalls[1].url, 'https://api.writebuddy.io.vn/grading/from-file')
    assert.ok(authCalls[1].headers['Idempotency-Key'])
    assert.deepEqual(JSON.parse(String(authCalls[1].body)), {
      r2UploadKey: 'tmp/grading-uploads/u1/abc.pdf',
      filename: 'essay.pdf',
      contentType: 'application/pdf',
      question: sampleEssay.question,
      task: sampleEssay.task,
      type: sampleEssay.type,
      questionId: sampleEssay.questionId,
    })

    // 4. Polled result returned cleanly
    assert.equal(res.data.overallBand, 7.5)
    assert.equal(res.quota?.remaining, 4)
  })

  it('falls back transparently to FormData multipart when /uploads/presign returns 404 (legacy VPS)', async () => {
    let directPutCalled = false
    let capturedBody: BodyInit | null | undefined
    let capturedIdemKey: string | undefined

    const file = new File([new Uint8Array(64)], 'scan.png', { type: 'image/png' })

    const res = await submitFileGradingWithPresign({
      apiBaseUrl: 'https://api.writebuddy.io.vn',
      essay: sampleEssay,
      file,
      getAuthHeaders: async () => ({ Authorization: 'Bearer tok' }),
      authFetchImpl: async (input, init) => {
        const url = String(input)
        if (url.endsWith('/uploads/presign')) {
          return new Response(JSON.stringify({ statusCode: 404, message: 'Cannot POST /uploads/presign' }), {
            status: 404,
          })
        }
        capturedBody = init?.body
        capturedIdemKey = ((init?.headers ?? {}) as Record<string, string>)['Idempotency-Key']
        return new Response(
          JSON.stringify({ status: 'completed', result: { overallBand: 7.0, essay: { ...sampleEssay, content: 'OCR' } } }),
          { status: 200 },
        )
      },
      directFetchImpl: async () => {
        directPutCalled = true
        return new Response(null, { status: 200 })
      },
    })

    assert.equal(directPutCalled, false)
    assert.ok(capturedBody instanceof FormData)
    assert.equal(capturedBody.get('question'), sampleEssay.question)
    assert.equal(capturedBody.get('task'), 'task2')
    assert.equal(capturedBody.get('questionId'), 'q_42')
    assert.ok(capturedIdemKey)
    assert.equal(res.data.overallBand, 7.0)
  })

  it('rejects files exceeding 10 MB before making any network request', async () => {
    let fetchCalled = false
    const oversizedFile = { name: 'huge.pdf', type: 'application/pdf', size: UPLOAD_PRESIGN_MAX_BYTES + 1 } as File

    await assert.rejects(
      () =>
        submitFileGradingWithPresign({
          apiBaseUrl: 'https://api.writebuddy.io.vn',
          essay: sampleEssay,
          file: oversizedFile,
          getAuthHeaders: async () => ({}),
          authFetchImpl: async () => {
            fetchCalled = true
            return new Response(null, { status: 200 })
          },
        }),
      /10 MB/,
    )
    assert.equal(fetchCalled, false)
  })

  it('falls back to filename extension when file.type is empty (.docx)', () => {
    assert.equal(
      resolveUploadMimeType({ name: 'my-essay.DOCX', type: '' }),
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    )
    assert.equal(resolveUploadMimeType({ name: 'photo.jpg', type: '' }), 'image/jpeg')
    assert.throws(() => resolveUploadMimeType({ name: 'notes.txt', type: '' }))
  })
})

describe('r2-presigned-upload: refused before upload', () => {
  const submit = (respond: () => Response) =>
    submitFileGradingWithPresign({
      apiBaseUrl: 'https://api.writebuddy.io.vn',
      essay: sampleEssay,
      file: new File([new Uint8Array(8)], 'essay.pdf', { type: 'application/pdf' }),
      getAuthHeaders: async () => ({}),
      authFetchImpl: async () => respond(),
      directFetchImpl: async () => assert.fail('nothing may be uploaded'),
    })

  it('keeps the status, so the learner is told the file was refused', async () => {
    await assert.rejects(
      submit(() => Response.json({ message: 'bad' }, { status: 422 })),
      (err: unknown) => err instanceof GradingRequestError && err.status === 422,
    )
  })

  it('keeps the quota error', async () => {
    await assert.rejects(submit(() => Response.json({ code: 'QUOTA_EXCEEDED', resetAt: 'x' }, { status: 429 })), QuotaExceededError)
  })
})
