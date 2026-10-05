import { z } from 'zod'

export const feedbackTypeSchema = z.enum([
  'bug',
  'improvement',
  'grading_experience',
  'other',
])
export type FeedbackType = z.infer<typeof feedbackTypeSchema>

export const feedbackScreenSchema = z.enum([
  'questions',
  'custom',
  'full_test_picker',
  'submit',
  'results',
  'submissions',
  'full_test_results',
  'other',
])
export type FeedbackScreen = z.infer<typeof feedbackScreenSchema>

const feedbackIdSchema = z.preprocess(
  (value) => (value === null || value === undefined ? undefined : value),
  z.string().trim().min(1).max(64).optional(),
)

const feedbackContextObjectSchema = z.object({
  path: z.string().trim().min(1).max(500).optional(),
  locale: z.string().trim().min(1).max(32).optional(),
  appVersion: z.string().trim().min(1).max(64).optional(),
  screen: feedbackScreenSchema.optional(),
  questionId: feedbackIdSchema.optional(),
  submissionId: feedbackIdSchema.optional(),
  fullTestSessionId: feedbackIdSchema.optional(),
  task1QuestionId: feedbackIdSchema.optional(),
  task2QuestionId: feedbackIdSchema.optional(),
})

export const feedbackContextSchema = feedbackContextObjectSchema.transform((context) =>
  Object.fromEntries(
    Object.entries(context).filter(([, value]) => value !== undefined && value !== null),
  ) as z.infer<typeof feedbackContextObjectSchema>,
)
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

/** Admin triage state; legacy docs without the field read as 'pending'. */
export const feedbackStatusSchema = z.enum(['pending', 'processed'])
export type FeedbackStatus = z.infer<typeof feedbackStatusSchema>

/** Admin ops: paginated feedback inbox query. */
export const adminFeedbackListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  status: feedbackStatusSchema.optional(),
})
export type AdminFeedbackListQuery = z.infer<typeof adminFeedbackListQuerySchema>

export const adminFeedbackItemSchema = z.object({
  id: z.string().min(1),
  userId: z.string().min(1),
  type: feedbackTypeSchema,
  message: z.string(),
  allowContact: z.boolean(),
  context: feedbackContextSchema,
  createdAt: z.string().min(1),
  status: feedbackStatusSchema,
  processedAt: z.string().min(1).nullable(),
})
export type AdminFeedbackItem = z.infer<typeof adminFeedbackItemSchema>

/** Admin ops: set feedback triage status. */
export const adminFeedbackSetStatusSchema = z.object({
  status: feedbackStatusSchema,
})
export type AdminFeedbackSetStatus = z.infer<typeof adminFeedbackSetStatusSchema>

export const adminFeedbackListResponseSchema = z.object({
  items: z.array(adminFeedbackItemSchema),
  total: z.number().int().min(0),
  page: z.number().int().min(1),
  limit: z.number().int().min(1),
  totalPages: z.number().int().min(0),
})
export type AdminFeedbackListResponse = z.infer<typeof adminFeedbackListResponseSchema>

export const adminRoleSchema = z.enum(['admin', 'content-editor'])
export type AdminRole = z.infer<typeof adminRoleSchema>

export const adminMeResponseSchema = z.object({
  ok: z.literal(true),
  role: adminRoleSchema,
})
export type AdminMeResponse = z.infer<typeof adminMeResponseSchema>
