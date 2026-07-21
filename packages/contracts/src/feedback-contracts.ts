import { z } from 'zod'

export const feedbackTypeSchema = z.enum([
  'bug',
  'improvement',
  'grading_experience',
  'other',
])
export type FeedbackType = z.infer<typeof feedbackTypeSchema>

export const feedbackContextSchema = z.object({
  path: z.string().trim().min(1).max(500).optional(),
  locale: z.string().trim().min(1).max(32).optional(),
  appVersion: z.string().trim().min(1).max(64).optional(),
})
export type FeedbackContext = z.infer<typeof feedbackContextSchema>

/** Client request body. Never includes userId/createdAt — server derives those. */
export const createFeedbackRequestSchema = z.object({
  type: feedbackTypeSchema,
  message: z.string().trim().min(10).max(1000),
  allowContact: z.boolean().optional(),
  context: feedbackContextSchema.optional(),
})
export type CreateFeedbackRequest = z.infer<typeof createFeedbackRequestSchema>

export const createFeedbackResponseSchema = z.object({
  id: z.string().min(1),
})
export type CreateFeedbackResponse = z.infer<typeof createFeedbackResponseSchema>
