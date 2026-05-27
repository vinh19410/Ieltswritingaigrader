import type { WritingQuestionsListResponse, WritingGuideResponse } from '@ielts-writing-ai-grader/contracts'

const API_BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:9001'

interface FetchWritingQuestionsParams {
  task?: 'task1' | 'task2'
  type?: string
  limit?: number
  offset?: number
}

export async function fetchWritingQuestions(
  params: FetchWritingQuestionsParams = {},
): Promise<WritingQuestionsListResponse> {
  const searchParams = new URLSearchParams()

  if (params.task) searchParams.set('task', params.task)
  if (params.type) searchParams.set('type', params.type)
  if (params.limit) searchParams.set('limit', String(params.limit))
  if (params.offset) searchParams.set('offset', String(params.offset))

  const url = `${API_BASE_URL}/writing-questions?${searchParams}`
  const res = await fetch(url)

  if (!res.ok) {
    throw new Error(`API error: ${res.status}`)
  }

  return res.json()
}

export async function fetchWritingGuide(questionId: string): Promise<WritingGuideResponse> {
  const res = await fetch(`${API_BASE_URL}/writing-questions/${questionId}/writing-guide`)
  if (!res.ok) throw new Error(`API error: ${res.status}`)
  return res.json()
}
