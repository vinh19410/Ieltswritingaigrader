import { z } from 'zod'
import { essayTypeSchema } from './grading-contracts.js'
import { writingQuestionTaskSchema } from './writing-question-contracts.js'

/**
 * Admin-only writing question status. Separate from the importer's schema
 * (which only ever writes `draft`) so the importer cannot accidentally
 * publish a question.
 */
export const writingQuestionStatusSchema = z.enum(['draft', 'published', 'archived'])
export type WritingQuestionStatus = z.infer<typeof writingQuestionStatusSchema>

/** Admin ops: paginated writing question directory query. */
export const adminWritingQuestionsListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  task: writingQuestionTaskSchema.optional(),
  type: z.string().trim().min(1).optional(),
  status: writingQuestionStatusSchema.optional(),
  search: z.string().trim().max(200).optional(),
})
export type AdminWritingQuestionsListQuery = z.infer<
  typeof adminWritingQuestionsListQuerySchema
>

/**
 * Admin question response — full detail. MUST NOT include `rawPayload` or
 * `contentHash`; those are internal importer/dedupe fields, never exposed.
 */
export const adminWritingQuestionResponseSchema = z.object({
  id: z.string(),
  task: writingQuestionTaskSchema,
  type: z.string(),
  title: z.string(),
  prompt: z.string(),
  imageUrl: z.string().optional(),
  sourceUrl: z.string().optional(),
  tags: z.array(z.string()),
  status: writingQuestionStatusSchema,
  difficulty: z.string().optional(),
  sampleAnswer: z.string().optional(),
  sourceName: z.string().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
  /** True when the public read path will not lazy-generate this surface. */
  hasWritingGuide: z.boolean(),
  hasCollocations: z.boolean(),
  hasSampleEssay: z.boolean(),
})
export type AdminWritingQuestionResponse = z.infer<
  typeof adminWritingQuestionResponseSchema
>

/**
 * List item = response + admin-only aggregates. `submissionCount` is the
 * number of submitted essays referencing this question (one `essays` document
 * with a matching canonical `questionId` per attempt). Opening a question and
 * custom submissions without a question reference never count.
 */
export const adminWritingQuestionListItemSchema =
  adminWritingQuestionResponseSchema.extend({
    submissionCount: z.number().int().min(0),
  })
export type AdminWritingQuestionListItem = z.infer<
  typeof adminWritingQuestionListItemSchema
>

export const adminWritingQuestionsListResponseSchema = z.object({
  items: z.array(adminWritingQuestionListItemSchema),
  total: z.number().int().min(0),
})
export type AdminWritingQuestionsListResponse = z.infer<
  typeof adminWritingQuestionsListResponseSchema
>

/** Create body — status always starts `draft`; contentHash is server-computed. */
export const adminWritingQuestionCreateSchema = z.object({
  task: writingQuestionTaskSchema,
  type: essayTypeSchema,
  title: z.string().trim().min(1),
  prompt: z.string().trim().min(1),
  imageUrl: z.string().url().optional(),
  sourceUrl: z.string().url().optional(),
  tags: z.array(z.string()).optional(),
  difficulty: z.string().optional(),
  sampleAnswer: z.string().optional(),
})
export type AdminWritingQuestionCreate = z.infer<
  typeof adminWritingQuestionCreateSchema
>

/**
 * Update body — partial edit. Optional fields accept `null` to explicitly
 * clear a previously set value (server `$unset`s them); `undefined`/omitted
 * leaves the current value untouched. Required content fields cannot be null.
 */
export const adminWritingQuestionUpdateSchema = z
  .object({
    task: writingQuestionTaskSchema.optional(),
    type: essayTypeSchema.optional(),
    title: z.string().trim().min(1).optional(),
    prompt: z.string().trim().min(1).optional(),
    imageUrl: z.string().url().nullish(),
    // Clear-only: after admin manual image upload, send null so the server
    // $unsets the YouPass/source anchor. Do not accept arbitrary URLs here —
    // that would widen SSRF staging for remove-watermark's fetch.
    sourceImageUrl: z.null().optional(),
    sourceUrl: z.string().url().nullish(),
    tags: z.array(z.string()).optional(),
    difficulty: z.string().nullish(),
    sampleAnswer: z.string().nullish(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided',
  })
export type AdminWritingQuestionUpdate = z.infer<
  typeof adminWritingQuestionUpdateSchema
>

/** Response from admin multipart image upload (R2 only; no DB write). */
export const adminQuestionUploadImageResponseSchema = z.object({
  imageUrl: z.string().url(),
})
export type AdminQuestionUploadImageResponse = z.infer<
  typeof adminQuestionUploadImageResponseSchema
>

export const adminWritingQuestionSetStatusSchema = z.object({
  status: writingQuestionStatusSchema,
})
export type AdminWritingQuestionSetStatus = z.infer<
  typeof adminWritingQuestionSetStatusSchema
>

export const adminWritingQuestionsBulkStatusSchema = z.object({
  ids: z.array(z.string().min(1)).min(1).max(200),
  status: writingQuestionStatusSchema,
})
export type AdminWritingQuestionsBulkStatus = z.infer<
  typeof adminWritingQuestionsBulkStatusSchema
>
