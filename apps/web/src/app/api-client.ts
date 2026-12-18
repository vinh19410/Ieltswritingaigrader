import type { WritingQuestionsListResponse, WritingQuestionResponse, WritingGuideResponse, EssaySubmission, FileGradingResponse, GradingResponse, GradingRewriteResponse, FullTestGradingSubmitResponse, PaginatedResponse, SubmissionListItem, SubmissionDetail, TrackingProgressResponse, UserSettings, UpdateUserSettingsRequest, OnboardingStatus, EntryTestResponse, CompleteOnboardingRequest, LeaderboardQuery, LeaderboardResponse, CreateOrderRequest, CreateOrderResponse, OrderStatusResponse, SubscriptionResponse, TransactionResponse, CollocationSuggestionsResponse, SampleEssayResponse, SubmissionShareState, SharedSubmission, ShareComment, ShareCommentList, CreateShareComment, UpdateShareComment, CreateFeedbackRequest, CreateFeedbackResponse, AdminMeResponse, AdminFeedbackItem, AdminFeedbackListResponse, FeedbackStatus, AdminUsersListResponse, AdminUserDetail, UsageStatsResponse, AdminWritingQuestionsListQuery, AdminWritingQuestionResponse, AdminWritingQuestionsListResponse, AdminWritingQuestionCreate, AdminWritingQuestionUpdate, AdminQuestionUploadImageResponse, WritingQuestionStatus, AdminWritingGuidePatch, AdminWritingGuideSurfaceResponse, AdminCollocationsPatch, AdminCollocationsSurfaceResponse, AdminSampleEssayPatch, AdminSampleEssaySurfaceResponse } from '@writebuddy/contracts'
import { PRICING_TIERS } from '@writebuddy/contracts'
import { buildSignInRedirectHref } from './auth-sign-in-redirect'
import { useMaintenanceStore, type RuntimeMaintenancePayload } from './maintenance-store'

const API_BASE_URL = import.meta.env?.VITE_API_URL ?? 'http://localhost:9001'

type TokenGetter = () => Promise<string | null>
let tokenGetter: TokenGetter | null = null

export function setTokenGetter(fn: TokenGetter) {
  tokenGetter = fn
}

const baseHeaders: Record<string, string> = {
  'ngrok-skip-browser-warning': '1',
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  if (!tokenGetter) return { ...baseHeaders }
  const token = await tokenGetter()
  if (!token) return { ...baseHeaders }
  return { ...baseHeaders, Authorization: `Bearer ${token}` }
}

function handleUnauthorized(res: Response): void {
  if (res.status === 401) {
    window.location.href = buildSignInRedirectHref()
  }
}

export async function detectMaintenanceResponse(
  res: Response,
): Promise<RuntimeMaintenancePayload | null> {
  if (res.status !== 503) return null

  const hasHeader = res.headers.get('X-WriteBuddy-Maintenance') === '1'
  const contentType = res.headers.get('content-type') ?? ''
  let body: Record<string, unknown> | null = null

  if (hasHeader || contentType.toLowerCase().includes('json')) {
    try {
      const parsed: unknown = await res.clone().json()
      if (parsed && typeof parsed === 'object') {
        body = parsed as Record<string, unknown>
      }
    } catch {
      body = null
    }
  }

  const hasBodyFlag = Boolean(body && body.maintenance === true)
  if (!hasHeader && !hasBodyFlag) return null

  const retryHeader = res.headers.get('Retry-After')
  const parsedRetryHeader = retryHeader ? Number.parseInt(retryHeader, 10) : Number.NaN
  const retryAfterSeconds =
    typeof body?.retryAfter === 'number'
      ? body.retryAfter
      : Number.isFinite(parsedRetryHeader) && parsedRetryHeader > 0
        ? parsedRetryHeader
        : null

  return {
    estimatedEndTime: typeof body?.estimatedEndTime === 'string' ? body.estimatedEndTime : null,
    step: typeof body?.step === 'number' ? body.step : null,
    messageVi: typeof body?.message === 'string' ? body.message : null,
    messageEn: typeof body?.messageEn === 'string' ? body.messageEn : null,
    retryAfterSeconds,
  }
}

async function authFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const merged = {
    ...init,
    headers: { ...baseHeaders, ...init?.headers },
  }
  const res = await fetch(input, merged)
  handleUnauthorized(res)
  if (res.status === 503) {
    const maintenance = await detectMaintenanceResponse(res)
    if (maintenance) {
      useMaintenanceStore.getState().activateRuntimeMaintenance(maintenance)
    }
  }
  return res
}

export type WaitTelemetryKind = 'grading' | 'rewrite' | 'full-test' | 'tab-hidden'

export type WaitTelemetryPayload = {
  kind: WaitTelemetryKind
  elapsedMs: number
  submissionId?: string
  phase?: string
}

const WAIT_EVENT_MAX_ELAPSED_MS = 600_000
const OBJECT_ID_RE = /^[a-f0-9]{24}$/

export function buildWaitTelemetryBody(payload: WaitTelemetryPayload): string {
  const elapsedMs = Math.min(WAIT_EVENT_MAX_ELAPSED_MS, Math.max(0, Math.round(payload.elapsedMs)))
  const body: Record<string, unknown> = {
    kind: payload.kind,
    elapsedMs,
  }
  if (payload.submissionId) {
    const id = payload.submissionId.toLowerCase()
    if (OBJECT_ID_RE.test(id)) body.submissionId = id
  }
  if (payload.phase && payload.phase.length <= 64) {
    body.phase = payload.phase
  }
  return JSON.stringify(body)
}

export async function postWaitEvent(payload: WaitTelemetryPayload): Promise<void> {
  const headers = await getAuthHeaders()
  const body = buildWaitTelemetryBody(payload)
  const url = `${API_BASE_URL}/telemetry/wait-event`
  try {
    await fetch(url, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body,
      keepalive: true,
    })
  } catch {
    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      navigator.sendBeacon(url, new Blob([body], { type: 'application/json' }))
    }
  }
}


export interface FetchWritingQuestionsParams {
  task?: 'task1' | 'task2'
  type?: string
  limit?: number
  offset?: number
}

export interface FetchOptions {
  signal?: AbortSignal
}

export async function fetchWritingQuestions(
  params: FetchWritingQuestionsParams = {},
  options: FetchOptions = {},
): Promise<WritingQuestionsListResponse> {
  const searchParams = new URLSearchParams()

  if (params.task) searchParams.set('task', params.task)
  if (params.type) searchParams.set('type', params.type)
  if (params.limit) searchParams.set('limit', String(params.limit))
  if (params.offset) searchParams.set('offset', String(params.offset))

  const url = `${API_BASE_URL}/writing-questions?${searchParams}`
  const res = await authFetch(url, { signal: options.signal })

  if (!res.ok) {
    throw new Error(`API error: ${res.status}`)
  }

  return res.json()
}

export async function fetchWritingQuestion(id: string, options: FetchOptions = {}): Promise<WritingQuestionResponse> {
  const res = await authFetch(`${API_BASE_URL}/writing-questions/${encodeURIComponent(id)}`, {
    signal: options.signal,
  })
  if (!res.ok) throw new Error(`API error: ${res.status}`)
  return res.json()
}

export async function fetchWritingGuide(questionId: string, options: FetchOptions = {}): Promise<WritingGuideResponse> {
  const res = await authFetch(`${API_BASE_URL}/writing-questions/${questionId}/writing-guide`, {
    signal: options.signal,
  })
  if (!res.ok) throw new Error(`API error: ${res.status}`)
  return res.json()
}

export async function fetchSampleEssay(questionId: string, options: FetchOptions = {}): Promise<SampleEssayResponse> {
  const res = await authFetch(`${API_BASE_URL}/writing-questions/${encodeURIComponent(questionId)}/sample-essay`, {
    signal: options.signal,
  })
  if (!res.ok) throw new Error(`API error: ${res.status}`)
  return res.json()
}

export interface QuotaInfo {
  remaining: number
  resetAt: string
  total: number
}

export interface GradingWithQuota {
  data: GradingResponse | FileGradingResponse
  quota: QuotaInfo | null
}

export interface FullTestGradingWithQuota {
  data: FullTestGradingSubmitResponse
  quota: QuotaInfo | null
}

export async function fetchQuota(options: FetchOptions = {}): Promise<QuotaInfo> {
  const authHeaders = await getAuthHeaders()
  const res = await authFetch(`${API_BASE_URL}/quota`, {
    headers: authHeaders,
    signal: options.signal,
  })
  if (!res.ok) throw new Error(`API error: ${res.status}`)
  return res.json()
}

export async function submitForGrading(essay: EssaySubmission): Promise<GradingWithQuota> {
  const authHeaders = await getAuthHeaders()
  const res = await authFetch(`${API_BASE_URL}/grading`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders },
    body: JSON.stringify({ essay }),
  })
  if (!res.ok) {
    if (res.status === 429) {
      const err = await res.json().catch(() => ({}))
      const quotaErr = err as { code?: string; remaining?: number; resetAt?: string }
      if (quotaErr.code === 'QUOTA_EXCEEDED' || quotaErr.code === 'DAILY_LIMIT_REACHED') {
        const error = new QuotaExceededError(quotaErr.resetAt ?? '')
        throw error
      }
    }
    const err = await res.json().catch(() => ({}))
    throw new Error((err as { message?: string }).message ?? `Grading failed: ${res.status}`)
  }

  const body = await res.json()
  const quota = parseQuotaHeaders(res)
  return { data: body.result, quota }
}

export async function submitForGradingWithFile(
  essay: Omit<EssaySubmission, 'content'>,
  file: File,
): Promise<GradingWithQuota> {
  const authHeaders = await getAuthHeaders()
  const formData = new FormData()
  formData.append('file', file)
  formData.append('question', essay.question)
  formData.append('task', essay.task)
  formData.append('type', essay.type)
  if (essay.questionId) formData.append('questionId', essay.questionId)

  const res = await authFetch(`${API_BASE_URL}/grading/from-file`, {
    method: 'POST',
    headers: authHeaders,
    body: formData,
  })
  if (!res.ok) {
    if (res.status === 429) {
      const err = await res.json().catch(() => ({}))
      const quotaErr = err as { code?: string; remaining?: number; resetAt?: string }
      if (quotaErr.code === 'QUOTA_EXCEEDED' || quotaErr.code === 'DAILY_LIMIT_REACHED') {
        throw new QuotaExceededError(quotaErr.resetAt ?? '')
      }
    }
    const err = await res.json().catch(() => ({}))
    throw new Error((err as { message?: string }).message ?? `File grading failed: ${res.status}`)
  }

  const body = await res.json()
  const quota = parseQuotaHeaders(res)
  return { data: body.result, quota }
}

export async function submitFullTestForGrading(
  task1: EssaySubmission,
  task2: EssaySubmission,
): Promise<FullTestGradingWithQuota> {
  const authHeaders = await getAuthHeaders()
  const res = await authFetch(`${API_BASE_URL}/grading/full-test`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders },
    body: JSON.stringify({ essays: { task1, task2 } }),
  })
  if (!res.ok) {
    if (res.status === 429) {
      const err = await res.json().catch(() => ({}))
      const quotaErr = err as { code?: string; resetAt?: string }
      if (quotaErr.code === 'QUOTA_EXCEEDED' || quotaErr.code === 'DAILY_LIMIT_REACHED') {
        throw new QuotaExceededError(quotaErr.resetAt ?? '')
      }
    }
    const err = await res.json().catch(() => ({}))
    throw new Error((err as { message?: string }).message ?? `Full test grading failed: ${res.status}`)
  }

  const body = await res.json()
  const quota = parseQuotaHeaders(res)
  return { data: body as FullTestGradingSubmitResponse, quota }
}

export class QuotaExceededError extends Error {
  public resetAt: string
  constructor(resetAt: string) {
    super('Đã hết lượt chấm hôm nay')
    this.name = 'QuotaExceededError'
    this.resetAt = resetAt
  }
}

function parseQuotaHeaders(res: Response): QuotaInfo | null {
  const remaining = res.headers.get('X-RateLimit-Remaining')
  const resetAt = res.headers.get('X-RateLimit-Reset')
  if (remaining === null) return null
  return {
    remaining: parseInt(remaining, 10),
    resetAt: resetAt ?? '',
    total: PRICING_TIERS.free.dailyGradingLimit,
  }
}

export async function fetchSubmissions(
  params: { page?: number; limit?: number } = {},
  options: FetchOptions = {},
): Promise<PaginatedResponse<SubmissionListItem>> {
  const authHeaders = await getAuthHeaders()
  const searchParams = new URLSearchParams()
  if (params.page) searchParams.set('page', String(params.page))
  if (params.limit) searchParams.set('limit', String(params.limit))

  const res = await authFetch(`${API_BASE_URL}/submissions?${searchParams}`, {
    headers: authHeaders,
    signal: options.signal,
  })
  if (!res.ok) throw new Error(`API error: ${res.status}`)
  return res.json()
}

export async function fetchQuestionSubmissions(
  questionId: string,
  params: { page?: number; limit?: number } = {},
  options: FetchOptions = {},
): Promise<PaginatedResponse<SubmissionListItem>> {
  const authHeaders = await getAuthHeaders()
  const searchParams = new URLSearchParams()
  if (params.page) searchParams.set('page', String(params.page))
  if (params.limit) searchParams.set('limit', String(params.limit))

  const res = await authFetch(`${API_BASE_URL}/submissions/question/${encodeURIComponent(questionId)}?${searchParams}`, {
    headers: authHeaders,
    signal: options.signal,
  })
  if (!res.ok) throw new Error(`API error: ${res.status}`)
  return res.json()
}

export async function fetchSubmissionDetail(
  id: string,
  options: FetchOptions = {},
): Promise<SubmissionDetail> {
  const authHeaders = await getAuthHeaders()
  const res = await authFetch(`${API_BASE_URL}/submissions/${encodeURIComponent(id)}`, {
    headers: authHeaders,
    signal: options.signal,
  })
  if (!res.ok) throw new Error(`API error: ${res.status}`)
  return res.json()
}

export async function fetchSubmissionShareState(
  submissionId: string,
  options: FetchOptions = {},
): Promise<SubmissionShareState> {
  const authHeaders = await getAuthHeaders()
  const res = await authFetch(`${API_BASE_URL}/submissions/${encodeURIComponent(submissionId)}/share`, {
    headers: authHeaders,
    signal: options.signal,
  })
  if (!res.ok) throw new Error(`API error: ${res.status}`)
  return res.json()
}

export async function updateSubmissionShareState(
  submissionId: string,
  enabled: boolean,
): Promise<SubmissionShareState> {
  const authHeaders = await getAuthHeaders()
  const res = await authFetch(`${API_BASE_URL}/submissions/${encodeURIComponent(submissionId)}/share`, {
    method: 'PUT',
    headers: { ...authHeaders, 'Content-Type': 'application/json' },
    body: JSON.stringify({ enabled }),
  })
  if (!res.ok) throw new Error(`API error: ${res.status}`)
  return res.json()
}

export async function fetchSharedSubmission(
  shareToken: string,
  options: FetchOptions = {},
): Promise<SharedSubmission> {
  const authHeaders = await getAuthHeaders()
  const res = await authFetch(`${API_BASE_URL}/shared-submissions/${encodeURIComponent(shareToken)}`, {
    headers: authHeaders,
    signal: options.signal,
  })
  if (res.status === 404) throw new Error('Shared submission not found')
  if (!res.ok) throw new Error(`API error: ${res.status}`)
  return res.json()
}

export async function fetchSharedComments(
  shareToken: string,
  params: { page?: number; limit?: number } = {},
  options: FetchOptions = {},
): Promise<ShareCommentList> {
  const authHeaders = await getAuthHeaders()
  const searchParams = new URLSearchParams()
  if (params.page) searchParams.set('page', String(params.page))
  if (params.limit) searchParams.set('limit', String(params.limit))
  const res = await authFetch(
    `${API_BASE_URL}/shared-submissions/${encodeURIComponent(shareToken)}/comments?${searchParams}`,
    { headers: authHeaders, signal: options.signal },
  )
  if (!res.ok) throw new Error(`API error: ${res.status}`)
  return res.json()
}

export async function createSharedComment(
  shareToken: string,
  body: CreateShareComment,
): Promise<ShareComment> {
  const authHeaders = await getAuthHeaders()
  const res = await authFetch(`${API_BASE_URL}/shared-submissions/${encodeURIComponent(shareToken)}/comments`, {
    method: 'POST',
    headers: { ...authHeaders, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(`API error: ${res.status}`)
  return res.json()
}

export async function updateSharedComment(
  shareToken: string,
  commentId: string,
  body: UpdateShareComment,
): Promise<ShareComment> {
  const authHeaders = await getAuthHeaders()
  const res = await authFetch(
    `${API_BASE_URL}/shared-submissions/${encodeURIComponent(shareToken)}/comments/${encodeURIComponent(commentId)}`,
    {
      method: 'PATCH',
      headers: { ...authHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    },
  )
  if (!res.ok) throw new Error(`API error: ${res.status}`)
  return res.json()
}

export async function deleteSharedComment(shareToken: string, commentId: string): Promise<void> {
  const authHeaders = await getAuthHeaders()
  const res = await authFetch(
    `${API_BASE_URL}/shared-submissions/${encodeURIComponent(shareToken)}/comments/${encodeURIComponent(commentId)}`,
    { method: 'DELETE', headers: authHeaders },
  )
  if (!res.ok) throw new Error(`API error: ${res.status}`)
}

export async function fetchTrackingProgress(options: FetchOptions = {}): Promise<TrackingProgressResponse> {
  const authHeaders = await getAuthHeaders()
  const res = await authFetch(`${API_BASE_URL}/tracking/progress`, {
    headers: authHeaders,
    signal: options.signal,
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error((err as { message?: string }).message ?? `API error: ${res.status}`)
  }
  return res.json()
}

export async function fetchUserSettings(options: FetchOptions = {}): Promise<UserSettings> {
  const authHeaders = await getAuthHeaders()
  const res = await authFetch(`${API_BASE_URL}/user-settings`, {
    headers: authHeaders,
    signal: options.signal,
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error((err as { message?: string }).message ?? `API error: ${res.status}`)
  }
  return res.json()
}

export async function updateUserSettings(data: UpdateUserSettingsRequest): Promise<UserSettings> {
  const authHeaders = await getAuthHeaders()
  const res = await authFetch(`${API_BASE_URL}/user-settings`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', ...authHeaders },
    body: JSON.stringify(data),
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error((err as { message?: string }).message ?? `API error: ${res.status}`)
  }
  return res.json()
}

export async function fetchOnboardingStatus(options: FetchOptions = {}): Promise<OnboardingStatus> {
  const authHeaders = await getAuthHeaders()
  const res = await authFetch(`${API_BASE_URL}/onboarding/status`, {
    headers: authHeaders,
    signal: options.signal,
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error((err as { message?: string }).message ?? `API error: ${res.status}`)
  }
  return res.json()
}

export async function submitEntryTest(content: string): Promise<EntryTestResponse> {
  const authHeaders = await getAuthHeaders()
  const res = await authFetch(`${API_BASE_URL}/onboarding/entry-test`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders },
    body: JSON.stringify({ content }),
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error((err as { message?: string }).message ?? `API error: ${res.status}`)
  }
  return res.json()
}

export async function completeOnboarding(data: CompleteOnboardingRequest): Promise<{ success: boolean }> {
  const authHeaders = await getAuthHeaders()
  const res = await authFetch(`${API_BASE_URL}/onboarding/complete`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders },
    body: JSON.stringify(data),
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error((err as { message?: string }).message ?? `API error: ${res.status}`)
  }
  return res.json()
}

export async function skipOnboarding(): Promise<{ success: boolean }> {
  const authHeaders = await getAuthHeaders()
  const res = await authFetch(`${API_BASE_URL}/onboarding/skip`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders },
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error((err as { message?: string }).message ?? `API error: ${res.status}`)
  }
  return res.json()
}

export async function fetchLeaderboard(
  params: Partial<LeaderboardQuery> = {},
  options: FetchOptions = {},
): Promise<LeaderboardResponse> {
  const authHeaders = await getAuthHeaders()
  const searchParams = new URLSearchParams()
  if (params.tab) searchParams.set('tab', params.tab)
  if (params.period) searchParams.set('period', params.period)
  if (params.task) searchParams.set('task', params.task)
  if (params.limit) searchParams.set('limit', String(params.limit))
  if (params.skip !== undefined) searchParams.set('skip', String(params.skip))

  const res = await authFetch(`${API_BASE_URL}/leaderboard?${searchParams}`, {
    headers: authHeaders,
    signal: options.signal,
  })
  if (!res.ok) throw new Error(`API error: ${res.status}`)
  return res.json()
}

// Payment API

export async function createOrder(body: CreateOrderRequest): Promise<CreateOrderResponse> {
  const res = await authFetch(`${API_BASE_URL}/payment/orders`, {
    method: 'POST',
    headers: { ...(await getAuthHeaders()), 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error('Failed to create order')
  return res.json()
}

export async function getOrderStatus(orderId: string): Promise<OrderStatusResponse> {
  const res = await authFetch(`${API_BASE_URL}/payment/orders/${orderId}`, {
    headers: await getAuthHeaders(),
  })
  if (!res.ok) throw new Error('Failed to get order status')
  return res.json()
}

export async function cancelOrder(orderId: string): Promise<void> {
  const res = await authFetch(`${API_BASE_URL}/payment/orders/${orderId}/cancel`, {
    method: 'POST',
    headers: await getAuthHeaders(),
  })
  if (!res.ok) throw new Error('Failed to cancel order')
}

export function getOrderStreamUrl(orderId: string): string {
  return `${API_BASE_URL}/payment/orders/${orderId}/stream`
}

export { getAuthHeaders }

// Subscription API

export async function getSubscription(): Promise<SubscriptionResponse | null> {
  const res = await authFetch(`${API_BASE_URL}/subscription`, {
    headers: await getAuthHeaders(),
  })
  if (res.status === 404) return null
  if (!res.ok) throw new Error('Failed to get subscription')
  return res.json()
}

export async function toggleAutoRenew(autoRenew: boolean): Promise<void> {
  const res = await authFetch(`${API_BASE_URL}/subscription`, {
    method: 'PATCH',
    headers: { ...(await getAuthHeaders()), 'Content-Type': 'application/json' },
    body: JSON.stringify({ autoRenew }),
  })
  if (!res.ok) throw new Error('Failed to toggle auto-renew')
}

export async function cancelSubscription(): Promise<void> {
  const res = await authFetch(`${API_BASE_URL}/subscription/cancel`, {
    method: 'POST',
    headers: await getAuthHeaders(),
  })
  if (!res.ok) throw new Error('Failed to cancel subscription')
}

export async function getTransactionHistory(): Promise<TransactionResponse[]> {
  const res = await authFetch(`${API_BASE_URL}/subscription/transactions`, {
    headers: await getAuthHeaders(),
  })
  if (!res.ok) throw new Error('Failed to get transaction history')
  return res.json()
}

// Collocation API

export async function fetchCollocations(questionId: string, options: FetchOptions = {}): Promise<CollocationSuggestionsResponse> {
  const res = await authFetch(`${API_BASE_URL}/writing-questions/${encodeURIComponent(questionId)}/collocations`, {
    signal: options.signal,
  })
  if (!res.ok) throw new Error(`API error: ${res.status}`)
  return res.json()
}

// Grading rewrite API

export async function generateFullEssayRewrite(submissionId: string): Promise<GradingRewriteResponse> {
  const res = await authFetch(`${API_BASE_URL}/grading/${encodeURIComponent(submissionId)}/rewrite`, {
    method: 'POST',
    headers: await getAuthHeaders(),
  })
  if (!res.ok) throw new Error(`Failed to generate rewrite: ${res.status}`)
  return res.json()
}

// Product feedback API

export async function submitFeedback(body: CreateFeedbackRequest): Promise<CreateFeedbackResponse> {
  const res = await authFetch(`${API_BASE_URL}/feedback`, {
    method: 'POST',
    headers: { ...(await getAuthHeaders()), 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(`Failed to submit feedback: ${res.status}`)
  return res.json()
}

// Admin Ops Console API

export class ApiHttpError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiHttpError'
    this.status = status
  }
}

export async function fetchAdminMe(options: FetchOptions = {}): Promise<AdminMeResponse> {
  const res = await authFetch(`${API_BASE_URL}/admin/me`, {
    headers: await getAuthHeaders(),
    signal: options.signal,
  })
  if (!res.ok) throw new ApiHttpError(res.status, `Admin me failed: ${res.status}`)
  // Deliberately NOT schema-parsed: during web/API deploy skew an older API
  // returns no `role`, and rejecting that response would lock admins out.
  // resolveAdminRole treats a missing role as admin for this reason.
  return res.json()
}

export async function fetchAdminUsageStats(
  params: { from?: string; to?: string; model?: string } = {},
  options: FetchOptions = {},
): Promise<UsageStatsResponse> {
  const search = new URLSearchParams()
  if (params.from) search.set('from', params.from)
  if (params.to) search.set('to', params.to)
  if (params.model) search.set('model', params.model)
  const qs = search.toString()
  const res = await authFetch(`${API_BASE_URL}/admin/usage-stats${qs ? `?${qs}` : ''}`, {
    headers: await getAuthHeaders(),
    signal: options.signal,
  })
  if (!res.ok) throw new ApiHttpError(res.status, `Admin usage stats failed: ${res.status}`)
  return res.json()
}

export async function fetchAdminFeedback(
  params: { page?: number; limit?: number; status?: FeedbackStatus } = {},
  options: FetchOptions = {},
): Promise<AdminFeedbackListResponse> {
  const search = new URLSearchParams()
  if (params.page != null) search.set('page', String(params.page))
  if (params.limit != null) search.set('limit', String(params.limit))
  if (params.status) search.set('status', params.status)
  const qs = search.toString()
  const res = await authFetch(`${API_BASE_URL}/admin/feedback${qs ? `?${qs}` : ''}`, {
    headers: await getAuthHeaders(),
    signal: options.signal,
  })
  if (!res.ok) throw new ApiHttpError(res.status, `Admin feedback failed: ${res.status}`)
  return res.json()
}

export async function updateAdminFeedbackStatus(
  id: string,
  status: FeedbackStatus,
): Promise<AdminFeedbackItem> {
  const res = await authFetch(`${API_BASE_URL}/admin/feedback/${encodeURIComponent(id)}/status`, {
    method: 'PATCH',
    headers: { ...(await getAuthHeaders()), 'Content-Type': 'application/json' },
    body: JSON.stringify({ status }),
  })
  if (!res.ok) throw new ApiHttpError(res.status, `Set feedback status failed: ${res.status}`)
  return res.json()
}

export async function fetchAdminUsers(
  params: {
    page?: number
    limit?: number
    q?: string
    sort?: 'createdAt' | 'lastGradedAt' | 'overallBand'
  } = {},
  options: FetchOptions = {},
): Promise<AdminUsersListResponse> {
  const search = new URLSearchParams()
  if (params.page != null) search.set('page', String(params.page))
  if (params.limit != null) search.set('limit', String(params.limit))
  if (params.q) search.set('q', params.q)
  if (params.sort) search.set('sort', params.sort)
  const qs = search.toString()
  const res = await authFetch(`${API_BASE_URL}/admin/users${qs ? `?${qs}` : ''}`, {
    headers: await getAuthHeaders(),
    signal: options.signal,
  })
  if (!res.ok) throw new ApiHttpError(res.status, `Admin users failed: ${res.status}`)
  return res.json()
}

export async function fetchAdminUser(
  userId: string,
  options: FetchOptions = {},
): Promise<AdminUserDetail> {
  const res = await authFetch(`${API_BASE_URL}/admin/users/${encodeURIComponent(userId)}`, {
    headers: await getAuthHeaders(),
    signal: options.signal,
  })
  if (!res.ok) throw new ApiHttpError(res.status, `Admin user failed: ${res.status}`)
  return res.json()
}

export async function fetchAdminUserSubmissions(
  userId: string,
  params: { page?: number; limit?: number } = {},
  options: FetchOptions = {},
): Promise<PaginatedResponse<SubmissionListItem>> {
  const search = new URLSearchParams()
  if (params.page != null) search.set('page', String(params.page))
  if (params.limit != null) search.set('limit', String(params.limit))
  const qs = search.toString()
  const res = await authFetch(
    `${API_BASE_URL}/admin/users/${encodeURIComponent(userId)}/submissions${qs ? `?${qs}` : ''}`,
    { headers: await getAuthHeaders(), signal: options.signal },
  )
  if (!res.ok) throw new ApiHttpError(res.status, `Admin user submissions failed: ${res.status}`)
  return res.json()
}

export async function fetchAdminUserSubmissionDetail(
  userId: string,
  submissionId: string,
  options: FetchOptions = {},
): Promise<SubmissionDetail> {
  const res = await authFetch(
    `${API_BASE_URL}/admin/users/${encodeURIComponent(userId)}/submissions/${encodeURIComponent(submissionId)}`,
    { headers: await getAuthHeaders(), signal: options.signal },
  )
  if (!res.ok) throw new ApiHttpError(res.status, `Admin submission detail failed: ${res.status}`)
  return res.json()
}

// Admin writing question directory API

export interface AdminWritingQuestionsBulkStatusResult {
  matchedCount: number
}

export async function fetchAdminQuestions(
  params: Partial<AdminWritingQuestionsListQuery> = {},
  options: FetchOptions = {},
): Promise<AdminWritingQuestionsListResponse> {
  const search = new URLSearchParams()
  if (params.page != null) search.set('page', String(params.page))
  if (params.limit != null) search.set('limit', String(params.limit))
  if (params.task) search.set('task', params.task)
  if (params.type) search.set('type', params.type)
  if (params.status) search.set('status', params.status)
  if (params.search) search.set('search', params.search)
  const qs = search.toString()
  const res = await authFetch(`${API_BASE_URL}/admin/questions${qs ? `?${qs}` : ''}`, {
    headers: await getAuthHeaders(),
    signal: options.signal,
  })
  if (!res.ok) throw new ApiHttpError(res.status, `Admin questions failed: ${res.status}`)
  return res.json()
}

export async function fetchAdminQuestion(
  id: string,
  options: FetchOptions = {},
): Promise<AdminWritingQuestionResponse> {
  const res = await authFetch(`${API_BASE_URL}/admin/questions/${encodeURIComponent(id)}`, {
    headers: await getAuthHeaders(),
    signal: options.signal,
  })
  if (!res.ok) throw new ApiHttpError(res.status, `Admin question failed: ${res.status}`)
  return res.json()
}

// Cached learning-surface reads for the admin console. These hit the admin
// verb routes only — the public `/writing-questions/:id/...` endpoints lazy-
// generate with AI on miss, so an admin preview must never call them.

export async function fetchAdminQuestionWritingGuide(
  id: string,
  options: FetchOptions = {},
): Promise<AdminWritingGuideSurfaceResponse> {
  const res = await authFetch(`${API_BASE_URL}/admin/questions/${encodeURIComponent(id)}/writing-guide`, {
    headers: await getAuthHeaders(),
    signal: options.signal,
  })
  if (!res.ok) throw new ApiHttpError(res.status, `Admin writing guide failed: ${res.status}`)
  return res.json()
}

export async function fetchAdminQuestionCollocations(
  id: string,
  options: FetchOptions = {},
): Promise<AdminCollocationsSurfaceResponse> {
  const res = await authFetch(`${API_BASE_URL}/admin/questions/${encodeURIComponent(id)}/collocations`, {
    headers: await getAuthHeaders(),
    signal: options.signal,
  })
  if (!res.ok) throw new ApiHttpError(res.status, `Admin collocations failed: ${res.status}`)
  return res.json()
}

export async function fetchAdminQuestionSampleEssay(
  id: string,
  options: FetchOptions = {},
): Promise<AdminSampleEssaySurfaceResponse> {
  const res = await authFetch(`${API_BASE_URL}/admin/questions/${encodeURIComponent(id)}/sample-essay`, {
    headers: await getAuthHeaders(),
    signal: options.signal,
  })
  if (!res.ok) throw new ApiHttpError(res.status, `Admin sample essay failed: ${res.status}`)
  return res.json()
}

/**
 * Nest surface PATCH rejections carry `{ message, issues }` — flatten both so
 * the editor footer shows the actual validation reason (e.g. word-floor or
 * framework-parity codes) instead of a bare "Invalid body".
 */
async function readSurfaceErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const body: unknown = await res.json()
    if (body && typeof body === 'object') {
      const { message, issues } = body as { message?: unknown; issues?: unknown }
      const messageText = typeof message === 'string' ? message : ''
      if (Array.isArray(issues) && issues.length > 0) {
        return `${messageText || fallback}: ${issues.map((issue) => String(issue)).join('; ')}`
      }
      if (messageText) return messageText
    }
  } catch {
    // Non-JSON or empty body — use the fallback below.
  }
  return fallback
}

/** Appended only when the linked regenerate pipeline (or an explicit caller) opts in. */
export function adminGenerateQuery(force?: boolean): string {
  return force ? '?force=true' : ''
}

export async function regenerateAdminQuestionWritingGuide(
  id: string,
  options: { force?: boolean } = {},
): Promise<AdminWritingGuideSurfaceResponse> {
  const res = await authFetch(
    `${API_BASE_URL}/admin/questions/${encodeURIComponent(id)}/generate-writing-guide${adminGenerateQuery(options.force)}`,
    { method: 'POST', headers: await getAuthHeaders() },
  )
  if (!res.ok) {
    const message = await readSurfaceErrorMessage(res, `Generate writing guide failed: ${res.status}`)
    throw new ApiHttpError(res.status, message)
  }
  return res.json()
}

export async function regenerateAdminQuestionCollocations(
  id: string,
  options: { force?: boolean } = {},
): Promise<AdminCollocationsSurfaceResponse> {
  const res = await authFetch(
    `${API_BASE_URL}/admin/questions/${encodeURIComponent(id)}/generate-collocations${adminGenerateQuery(options.force)}`,
    { method: 'POST', headers: await getAuthHeaders() },
  )
  if (!res.ok) {
    const message = await readSurfaceErrorMessage(res, `Generate collocations failed: ${res.status}`)
    throw new ApiHttpError(res.status, message)
  }
  return res.json()
}

export async function regenerateAdminQuestionSampleEssay(
  id: string,
  options: { force?: boolean } = {},
): Promise<AdminSampleEssaySurfaceResponse> {
  const res = await authFetch(
    `${API_BASE_URL}/admin/questions/${encodeURIComponent(id)}/generate-sample-essay${adminGenerateQuery(options.force)}`,
    { method: 'POST', headers: await getAuthHeaders() },
  )
  if (!res.ok) {
    const message = await readSurfaceErrorMessage(res, `Generate sample essay failed: ${res.status}`)
    throw new ApiHttpError(res.status, message)
  }
  return res.json()
}

export async function updateAdminQuestionWritingGuide(
  id: string,
  body: AdminWritingGuidePatch,
): Promise<AdminWritingGuideSurfaceResponse> {
  const res = await authFetch(`${API_BASE_URL}/admin/questions/${encodeURIComponent(id)}/writing-guide`, {
    method: 'PATCH',
    headers: { ...(await getAuthHeaders()), 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) {
    const message = await readSurfaceErrorMessage(res, `Update writing guide failed: ${res.status}`)
    throw new ApiHttpError(res.status, message)
  }
  return res.json()
}

export async function updateAdminQuestionCollocations(
  id: string,
  body: AdminCollocationsPatch,
): Promise<AdminCollocationsSurfaceResponse> {
  const res = await authFetch(`${API_BASE_URL}/admin/questions/${encodeURIComponent(id)}/collocations`, {
    method: 'PATCH',
    headers: { ...(await getAuthHeaders()), 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) {
    const message = await readSurfaceErrorMessage(res, `Update collocations failed: ${res.status}`)
    throw new ApiHttpError(res.status, message)
  }
  return res.json()
}

export async function updateAdminQuestionSampleEssay(
  id: string,
  body: AdminSampleEssayPatch,
): Promise<AdminSampleEssaySurfaceResponse> {
  const res = await authFetch(`${API_BASE_URL}/admin/questions/${encodeURIComponent(id)}/sample-essay`, {
    method: 'PATCH',
    headers: { ...(await getAuthHeaders()), 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) {
    const message = await readSurfaceErrorMessage(res, `Update sample essay failed: ${res.status}`)
    throw new ApiHttpError(res.status, message)
  }
  return res.json()
}

export async function createAdminQuestion(
  body: AdminWritingQuestionCreate,
): Promise<AdminWritingQuestionResponse> {
  const res = await authFetch(`${API_BASE_URL}/admin/questions`, {
    method: 'POST',
    headers: { ...(await getAuthHeaders()), 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new ApiHttpError(res.status, `Create question failed: ${res.status}`)
  return res.json()
}

export async function updateAdminQuestion(
  id: string,
  body: AdminWritingQuestionUpdate,
): Promise<AdminWritingQuestionResponse> {
  const res = await authFetch(`${API_BASE_URL}/admin/questions/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { ...(await getAuthHeaders()), 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new ApiHttpError(res.status, `Update question failed: ${res.status}`)
  return res.json()
}

export async function setAdminQuestionStatus(
  id: string,
  status: WritingQuestionStatus,
): Promise<AdminWritingQuestionResponse> {
  const res = await authFetch(`${API_BASE_URL}/admin/questions/${encodeURIComponent(id)}/status`, {
    method: 'PATCH',
    headers: { ...(await getAuthHeaders()), 'Content-Type': 'application/json' },
    body: JSON.stringify({ status }),
  })
  if (!res.ok) throw new ApiHttpError(res.status, `Set question status failed: ${res.status}`)
  return res.json()
}

export async function bulkSetAdminQuestionStatus(
  ids: string[],
  status: WritingQuestionStatus,
): Promise<AdminWritingQuestionsBulkStatusResult> {
  const res = await authFetch(`${API_BASE_URL}/admin/questions/bulk-status`, {
    method: 'PATCH',
    headers: { ...(await getAuthHeaders()), 'Content-Type': 'application/json' },
    body: JSON.stringify({ ids, status }),
  })
  if (!res.ok) throw new ApiHttpError(res.status, `Bulk set question status failed: ${res.status}`)
  return res.json()
}

export async function archiveAdminQuestion(id: string): Promise<AdminWritingQuestionResponse> {
  const res = await authFetch(`${API_BASE_URL}/admin/questions/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: await getAuthHeaders(),
  })
  if (!res.ok) throw new ApiHttpError(res.status, `Archive question failed: ${res.status}`)
  return res.json()
}

/**
 * Best-effort read of a Nest exception's JSON body (`{ message }`) so the UI
 * can surface the server's actual Vietnamese failure reason (e.g. "Xử lý ảnh
 * thất bại: ...") instead of a bare status code. Falls back silently on a
 * non-JSON or unexpectedly shaped body.
 */
async function readErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const body: unknown = await res.json()
    if (body && typeof body === 'object' && typeof (body as { message?: unknown }).message === 'string') {
      return (body as { message: string }).message
    }
  } catch {
    // Non-JSON or empty body — use the fallback below.
  }
  return fallback
}

/**
 * Manual re-dewatermark trigger: re-runs download + watermark-removal + R2
 * upload for this question's image and returns the updated question (bare,
 * mirrors `updateAdminQuestion`'s response shape — not wrapped).
 */
export async function removeAdminQuestionWatermark(id: string): Promise<AdminWritingQuestionResponse> {
  const res = await authFetch(`${API_BASE_URL}/admin/questions/${encodeURIComponent(id)}/remove-watermark`, {
    method: 'POST',
    headers: await getAuthHeaders(),
  })
  if (!res.ok) {
    const message = await readErrorMessage(res, `Remove watermark failed: ${res.status}`)
    throw new ApiHttpError(res.status, message)
  }
  return res.json()
}

/**
 * Admin multipart image upload to R2. Does not write Mongo — caller sets
 * form.imageUrl from the returned public URL. Do not set Content-Type so the
 * browser can attach the multipart boundary.
 */
export async function uploadAdminQuestionImage(params: {
  file: File
  existingImageUrl?: string
  questionId?: string
}): Promise<AdminQuestionUploadImageResponse> {
  const formData = new FormData()
  formData.append('file', params.file)
  if (params.existingImageUrl) formData.append('existingImageUrl', params.existingImageUrl)
  if (params.questionId) formData.append('questionId', params.questionId)

  const res = await authFetch(`${API_BASE_URL}/admin/questions/upload-image`, {
    method: 'POST',
    headers: await getAuthHeaders(),
    body: formData,
  })
  if (!res.ok) {
    const message = await readErrorMessage(res, `Upload image failed: ${res.status}`)
    throw new ApiHttpError(res.status, message)
  }
  return res.json()
}
