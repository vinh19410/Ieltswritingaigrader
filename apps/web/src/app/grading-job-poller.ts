import {
  PRICING_TIERS,
  gradingJobAcceptedResponseSchema,
  gradingJobPollResponseSchema,
} from '@writebuddy/contracts'

export const GRADING_POLL_BACKOFF_MS = [1_500, 3_000, 5_000] as const
export const GRADING_POLL_DEFAULT_TIMEOUT_MS = 240_000
export const GRADING_POLL_MAX_TRANSIENT_ERRORS = 3

export interface QuotaInfo {
  remaining: number
  resetAt: string
  total: number
}

export class QuotaExceededError extends Error {
  public resetAt: string
  public total: number
  constructor(resetAt: string, total: number) {
    super('Đã hết lượt chấm hôm nay')
    this.name = 'QuotaExceededError'
    this.resetAt = resetAt
    this.total = total
  }
}

/** The job reached the terminal `failed` state. `errorCode` is for branching and logs, never for display. */
export class GradingJobFailedError extends Error {
  readonly errorCode: string | null
  constructor(message: string, errorCode: string | null) {
    super(message)
    this.name = 'GradingJobFailedError'
    this.errorCode = errorCode
  }
}

/** The server answered the request with an error status. */
export class GradingRequestError extends Error {
  readonly status: number
  constructor(message: string, status: number) {
    super(message)
    this.name = 'GradingRequestError'
    this.status = status
  }
}

/** The server has, or may have, the essay but we did not get its result: it may still be graded. */
export class GradingStatusUnknownError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message)
    this.name = 'GradingStatusUnknownError'
    this.cause = options?.cause
  }
}

/** The user's daily total as the API reports it; the free plan's total when it reports none. */
function parseDailyTotal(res: Response): number {
  const raw = res.headers.get('X-RateLimit-Limit') ?? ''
  const total = Number(raw)
  return /^\d+$/.test(raw) && total > 0 ? total : PRICING_TIERS.free.dailyGradingLimit
}

export function parseQuotaHeaders(res: Response): QuotaInfo | null {
  const remaining = res.headers.get('X-RateLimit-Remaining')
  if (remaining === null) return null
  return {
    remaining: Number.parseInt(remaining, 10),
    resetAt: res.headers.get('X-RateLimit-Reset') ?? '',
    total: parseDailyTotal(res),
  }
}

export interface SubmitAndPollJobOptions<T> {
  apiBaseUrl: string
  submitPath: string
  body?: BodyInit | null
  headers?: Record<string, string>
  getAuthHeaders: () => Promise<Record<string, string>>
  fetchImpl?: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>
  extractSyncResult?: (body: unknown) => T
  extractJobResult?: (result: unknown) => T
  fallbackErrorPrefix?: string
  idempotencyKey?: string
  backoffMs?: readonly number[]
  timeoutMs?: number
  maxTransientErrors?: number
  signal?: AbortSignal
  now?: () => number
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>
}

export interface SubmitAndPollJobResult<T> {
  data: T
  quota: QuotaInfo | null
  jobId?: string
}

function defaultSleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return Promise.reject(new DOMException('Aborted', 'AbortError'))
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer)
      reject(new DOMException('Aborted', 'AbortError'))
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

function createIdempotencyKey(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') return globalThis.crypto.randomUUID()
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`
}

export async function throwSubmitHttpError(res: Response, fallbackPrefix: string): Promise<never> {
  const err = await res.json().catch(() => ({}))
  if (res.status === 429) {
    const quotaErr = err as { code?: string; resetAt?: string }
    if (quotaErr.code === 'QUOTA_EXCEEDED' || quotaErr.code === 'DAILY_LIMIT_REACHED') {
      throw new QuotaExceededError(quotaErr.resetAt ?? '', parseDailyTotal(res))
    }
  }
  const message = (err as { message?: string }).message
  throw new GradingRequestError(
    typeof message === 'string' && message.trim() ? message : `${fallbackPrefix}: ${res.status}`,
    res.status,
  )
}

export function isAbortError(err: unknown): boolean {
  return (err as { name?: unknown } | null)?.name === 'AbortError'
}

/**
 * For errors raised once the essay may have reached the server. Definite outcomes pass
 * through; anything else means we lost track of the job, not that grading failed.
 */
function toLostTrackError(err: unknown, message: string, signal?: AbortSignal): unknown {
  if (isAbortError(err)) return err
  if (signal?.aborted) return new DOMException('Aborted', 'AbortError')
  if (
    err instanceof GradingJobFailedError ||
    err instanceof GradingStatusUnknownError ||
    err instanceof QuotaExceededError
  ) {
    return err
  }
  return new GradingStatusUnknownError(message, { cause: err })
}

export function unwrapGradingResult<T>(payload: unknown): T {
  if (payload && typeof payload === 'object' && 'result' in payload && (payload as { result?: unknown }).result !== undefined) {
    return (payload as { result: T }).result
  }
  return payload as T
}

export async function submitAndPollJob<T>(
  options: SubmitAndPollJobOptions<T>,
): Promise<SubmitAndPollJobResult<T>> {
  const {
    apiBaseUrl,
    submitPath,
    body,
    headers: extraHeaders,
    getAuthHeaders,
    fetchImpl = globalThis.fetch,
    fallbackErrorPrefix = 'Grading failed',
    idempotencyKey = createIdempotencyKey(),
    signal,
  } = options

  const baseUrl = apiBaseUrl.replace(/\/+$/, '')
  // Resolved first: a failure here means nothing was sent.
  const authHeaders = await getAuthHeaders()
  let submitRes: Response
  try {
    submitRes = await fetchImpl(`${baseUrl}${submitPath}`, {
      method: 'POST',
      headers: { ...extraHeaders, ...authHeaders, 'Idempotency-Key': idempotencyKey },
      body,
      signal,
    })
  } catch (err) {
    throw toLostTrackError(err, 'No response to the grading request', signal)
  }
  if (!submitRes.ok) await throwSubmitHttpError(submitRes, fallbackErrorPrefix)

  try {
    return await readJobResult(submitRes, baseUrl, options)
  } catch (err) {
    throw toLostTrackError(err, 'Lost track of an accepted grading job', signal)
  }
}

async function readJobResult<T>(
  submitRes: Response,
  baseUrl: string,
  options: SubmitAndPollJobOptions<T>,
): Promise<SubmitAndPollJobResult<T>> {
  const {
    getAuthHeaders,
    fetchImpl = globalThis.fetch,
    extractSyncResult = (raw) => raw as T,
    extractJobResult = (raw) => raw as T,
    fallbackErrorPrefix = 'Grading failed',
    backoffMs = GRADING_POLL_BACKOFF_MS,
    timeoutMs = GRADING_POLL_DEFAULT_TIMEOUT_MS,
    maxTransientErrors = GRADING_POLL_MAX_TRANSIENT_ERRORS,
    signal,
    now = () => Date.now(),
    sleep = defaultSleep,
  } = options

  let quota = parseQuotaHeaders(submitRes)
  const submitBody: unknown = await submitRes.json()
  if (submitRes.status !== 202) {
    return { data: extractSyncResult(submitBody), quota }
  }

  const accepted = gradingJobAcceptedResponseSchema.parse(submitBody)
  const jobUrl = `${baseUrl}/grading/jobs/${encodeURIComponent(accepted.jobId)}`
  const deadline = now() + timeoutMs
  let attempt = 0
  let transientErrors = 0
  let skipInitialDelay = accepted.status === 'completed' || accepted.status === 'failed'

  while (true) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')
    if (now() >= deadline) throw new GradingStatusUnknownError('Grading job timed out')

    if (!skipInitialDelay) {
      const delayMs = backoffMs[Math.min(attempt, backoffMs.length - 1)] ?? 5_000
      attempt += 1
      await sleep(delayMs, signal)
    }
    skipInitialDelay = false

    let pollRes: Response
    try {
      pollRes = await fetchImpl(jobUrl, { method: 'GET', headers: await getAuthHeaders(), signal })
    } catch (err) {
      if (signal?.aborted) throw err
      if (++transientErrors > maxTransientErrors) {
        throw new GradingStatusUnknownError('Failed to poll grading job', { cause: err })
      }
      continue
    }

    if (pollRes.status >= 500 || pollRes.status === 408 || pollRes.status === 429) {
      if (++transientErrors > maxTransientErrors) {
        throw new GradingStatusUnknownError(`Grading job poll failed: ${pollRes.status}`)
      }
      continue
    }
    if (!pollRes.ok) await throwSubmitHttpError(pollRes, 'Grading job poll failed')

    transientErrors = 0
    if (!quota) quota = parseQuotaHeaders(pollRes)
    const pollBody = gradingJobPollResponseSchema.parse(await pollRes.json())

    if (pollBody.status === 'completed') {
      return { data: extractJobResult(pollBody.result), quota, jobId: accepted.jobId }
    }
    if (pollBody.status === 'failed') {
      throw new GradingJobFailedError(
        pollBody.errorMessage || pollBody.errorCode || `${fallbackErrorPrefix}: job failed`,
        pollBody.errorCode ?? null,
      )
    }
  }
}
