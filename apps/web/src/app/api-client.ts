import type { WritingQuestionsListResponse, WritingQuestionResponse, WritingGuideResponse, EssaySubmission, GradingResponse, PaginatedResponse, SubmissionListItem, SubmissionDetail } from '@ielts-writing-ai-grader/contracts'

const API_BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:9001'

type TokenGetter = () => Promise<string | null>
let tokenGetter: TokenGetter | null = null

export function setTokenGetter(fn: TokenGetter) {
  tokenGetter = fn
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  if (!tokenGetter) return {}
  const token = await tokenGetter()
  if (!token) return {}
  return { Authorization: `Bearer ${token}` }
}

export interface FetchWritingQuestionsParams {
  task?: 'task1' | 'task2'
  type?: string
  limit?: number
  offset?: number
}

interface FetchOptions {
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
  const res = await fetch(url, { signal: options.signal })

  if (!res.ok) {
    throw new Error(`API error: ${res.status}`)
  }

  return res.json()
}

export async function fetchWritingQuestion(id: string, options: FetchOptions = {}): Promise<WritingQuestionResponse> {
  const res = await fetch(`${API_BASE_URL}/writing-questions/${encodeURIComponent(id)}`, {
    signal: options.signal,
  })
  if (!res.ok) throw new Error(`API error: ${res.status}`)
  return res.json()
}

export async function fetchWritingGuide(questionId: string, options: FetchOptions = {}): Promise<WritingGuideResponse> {
  const res = await fetch(`${API_BASE_URL}/writing-questions/${questionId}/writing-guide`, {
    signal: options.signal,
  })
  if (!res.ok) throw new Error(`API error: ${res.status}`)
  return res.json()
}

export async function submitForGrading(essay: EssaySubmission): Promise<GradingResponse> {
  const authHeaders = await getAuthHeaders()
  const res = await fetch(`${API_BASE_URL}/grading`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders },
    body: JSON.stringify({ essay }),
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error((err as { message?: string }).message ?? `Grading failed: ${res.status}`)
  }
  return res.json()
}

export async function fetchSubmissions(
  params: { page?: number; limit?: number } = {},
  options: FetchOptions = {},
): Promise<PaginatedResponse<SubmissionListItem>> {
  const authHeaders = await getAuthHeaders()
  const searchParams = new URLSearchParams()
  if (params.page) searchParams.set('page', String(params.page))
  if (params.limit) searchParams.set('limit', String(params.limit))

  const res = await fetch(`${API_BASE_URL}/submissions?${searchParams}`, {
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

  const res = await fetch(`${API_BASE_URL}/submissions/question/${encodeURIComponent(questionId)}?${searchParams}`, {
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
  const res = await fetch(`${API_BASE_URL}/submissions/${encodeURIComponent(id)}`, {
    headers: authHeaders,
    signal: options.signal,
  })
  if (!res.ok) throw new Error(`API error: ${res.status}`)
  return res.json()
}

// --- Drills API ---

export interface GenerateDrillsParams {
  errors: { category: string; count: number; examples: { text: string; correction: string; explanation: string }[] }[]
  difficulty?: number
  submissionId?: string
}

export async function generateDrills(params: GenerateDrillsParams): Promise<{ ok: boolean; questionIds: string[]; generatedCount: number }> {
  const authHeaders = await getAuthHeaders()
  const res = await fetch(`${API_BASE_URL}/drills/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders },
    body: JSON.stringify(params),
  })
  if (!res.ok) throw new Error(`Drill generation failed: ${res.status}`)
  return res.json()
}

export interface FetchDrillsParams {
  category?: string
  type?: string
  difficulty?: number
  limit?: number
  skip?: number
}

export async function fetchDrills(params: FetchDrillsParams = {}, options: FetchOptions = {}) {
  const authHeaders = await getAuthHeaders()
  const searchParams = new URLSearchParams()
  if (params.category) searchParams.set('category', params.category)
  if (params.type) searchParams.set('type', params.type)
  if (params.difficulty) searchParams.set('difficulty', String(params.difficulty))
  if (params.limit) searchParams.set('limit', String(params.limit))
  if (params.skip) searchParams.set('skip', String(params.skip))

  const res = await fetch(`${API_BASE_URL}/drills?${searchParams}`, {
    headers: authHeaders,
    signal: options.signal,
  })
  if (!res.ok) throw new Error(`API error: ${res.status}`)
  return res.json() as Promise<{ ok: boolean; questions: DrillQuestionDoc[] }>
}

export async function fetchDrillStats(options: FetchOptions = {}) {
  const authHeaders = await getAuthHeaders()
  const res = await fetch(`${API_BASE_URL}/drills/stats`, {
    headers: authHeaders,
    signal: options.signal,
  })
  if (!res.ok) throw new Error(`API error: ${res.status}`)
  return res.json() as Promise<{ ok: boolean; stats: DrillStatsDoc | null }>
}

export async function fetchReviewQueue(limit = 10, options: FetchOptions = {}) {
  const authHeaders = await getAuthHeaders()
  const res = await fetch(`${API_BASE_URL}/drills/review-queue?limit=${limit}`, {
    headers: authHeaders,
    signal: options.signal,
  })
  if (!res.ok) throw new Error(`API error: ${res.status}`)
  return res.json() as Promise<{ ok: boolean; questions: DrillQuestionDoc[] }>
}

export async function fetchLeaderboard(limit = 20, skip = 0, options: FetchOptions = {}) {
  const authHeaders = await getAuthHeaders()
  const res = await fetch(`${API_BASE_URL}/drills/leaderboard?limit=${limit}&skip=${skip}`, {
    headers: authHeaders,
    signal: options.signal,
  })
  if (!res.ok) throw new Error(`API error: ${res.status}`)
  return res.json() as Promise<{ ok: boolean; entries: LeaderboardEntryDoc[] }>
}

export async function submitDrillAnswer(questionId: string, answer: string, timeTakenMs?: number) {
  const authHeaders = await getAuthHeaders()
  const res = await fetch(`${API_BASE_URL}/drills/${encodeURIComponent(questionId)}/answer`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders },
    body: JSON.stringify({ answer, timeTakenMs }),
  })
  if (!res.ok) throw new Error(`Answer submission failed: ${res.status}`)
  return res.json() as Promise<DrillAnswerResult>
}

export interface DrillQuestionDoc {
  _id: string
  type: 'mcq' | 'fill_blank' | 'error_correction'
  category: string
  difficulty: number
  prompt: string
  context?: string
  options?: string[]
  correctAnswer: string
  explanation: string
  createdAt: string
}

export interface DrillStatsDoc {
  userId: string
  xp: number
  level: number
  currentStreak: number
  longestStreak: number
  badges: { id: string; name: string; description: string; icon: string; earnedAt: string }[]
  categoryMastery: Record<string, number>
  totalDrillsCompleted: number
}

export interface LeaderboardEntryDoc {
  userId: string
  xp: number
  level: number
  currentStreak: number
}

export interface DrillAnswerResult {
  ok: boolean
  isCorrect: boolean
  correctAnswer: string
  explanation: string
  xpEarned: number
  newBadges: { id: string; name: string; description: string; icon: string }[]
}
