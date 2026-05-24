import { z } from 'zod'

export const essaySubmissionSchema = z.object({
  content: z.string().min(1),
  question: z.string().min(1),
  task: z.string().min(1),
  type: z.string().min(1),
})

export type EssaySubmission = z.infer<typeof essaySubmissionSchema>

export const gradingRequestSchema = z.object({
  essay: essaySubmissionSchema,
})

export type GradingRequest = z.infer<typeof gradingRequestSchema>

export const gradingResponseSchema = z.object({
  message: z.string(),
  received: gradingRequestSchema,
  status: z.literal('placeholder'),
})

export type GradingResponse = z.infer<typeof gradingResponseSchema>

export function createPlaceholderGradingResponse(
  request: GradingRequest,
): GradingResponse {
  return {
    message: 'Grading API scaffold only. Real scoring is not wired yet.',
    received: request,
    status: 'placeholder',
  }
}
