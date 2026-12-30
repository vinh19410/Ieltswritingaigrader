import { z } from 'zod'
import { writingQuestionStatusSchema } from './admin-writing-questions-contracts.js'
import { writingQuestionTaskSchema } from './writing-question-contracts.js'

export const INTERNAL_BATCH_UPSERT_MAX_ITEMS = 20
export const INTERNAL_UPLOAD_PRESIGN_MAX_BYTES = 8 * 1024 * 1024 // 8 MB

const internalSourceImageUrlSchema = z
  .string()
  .trim()
  .min(1)
  .refine((value) => !/^data:/i.test(value), {
    message: 'Base64 data: URIs are not allowed for sourceImageUrl',
  })
  .refine(
    (value) => {
      try {
        const parsed = new URL(value)
        return parsed.protocol === 'https:' || parsed.protocol === 'http:'
      } catch {
        return false
      }
    },
    { message: 'sourceImageUrl must be a valid http(s) URL' },
  )

export const internalWritingQuestionItemSchema = z.object({
  contentHash: z.string().trim().min(1),
  task: writingQuestionTaskSchema,
  type: z.string().trim(),
  status: writingQuestionStatusSchema.optional(),
  title: z.string().trim().min(1),
  promptText: z.string().trim().min(1),
  sourceUrl: z.string().url().nullish(),
  sourceImageUrl: internalSourceImageUrlSchema.nullish(),
  tags: z.array(z.string()).optional(),
  visualInventory: z.unknown().nullish(),
  meta: z.record(z.string(), z.unknown()).nullish(),
  rawPayload: z.unknown().nullish(),
})
export type InternalWritingQuestionItem = z.infer<typeof internalWritingQuestionItemSchema>

export const internalBatchUpsertQuestionsRequestSchema = z.object({
  items: z
    .array(internalWritingQuestionItemSchema)
    .min(1)
    .max(INTERNAL_BATCH_UPSERT_MAX_ITEMS),
})
export type InternalBatchUpsertQuestionsRequest = z.infer<
  typeof internalBatchUpsertQuestionsRequestSchema
>

export const internalBatchUpsertQuestionsResponseSchema = z.object({
  inserted: z.number().int().min(0),
  updated: z.number().int().min(0),
  ids: z.array(z.string()).optional(),
})
export type InternalBatchUpsertQuestionsResponse = z.infer<
  typeof internalBatchUpsertQuestionsResponseSchema
>

export const internalCrawlRunStatusSchema = z.enum(['success', 'failed', 'running'])
export type InternalCrawlRunStatus = z.infer<typeof internalCrawlRunStatusSchema>

export const internalCrawlRunCreateSchema = z.object({
  status: internalCrawlRunStatusSchema,
  stats: z.record(z.string(), z.unknown()),
  orphanCandidates: z.array(z.unknown()).nullish(),
  startedAt: z.string().min(1),
  finishedAt: z.string().min(1).nullish(),
})
export type InternalCrawlRunCreate = z.infer<typeof internalCrawlRunCreateSchema>

export const internalUploadPresignContentTypeSchema = z.enum([
  'image/png',
  'image/jpeg',
  'image/webp',
])
export type InternalUploadPresignContentType = z.infer<
  typeof internalUploadPresignContentTypeSchema
>

export const internalUploadPresignRequestSchema = z.object({
  objectKey: z.string().trim().min(1).max(512),
  contentType: internalUploadPresignContentTypeSchema,
  sizeBytes: z.number().int().min(1).max(INTERNAL_UPLOAD_PRESIGN_MAX_BYTES),
  cacheControl: z.string().trim().min(1).max(256).optional(),
})
export type InternalUploadPresignRequest = z.infer<typeof internalUploadPresignRequestSchema>

export const internalQuestionSurfaceTypeSchema = z.enum([
  'writing_guide',
  'collocations',
  'sample_essay',
])
export type InternalQuestionSurfaceType = z.infer<typeof internalQuestionSurfaceTypeSchema>

const internalQuestionSurfaceUpsertSchema = z.object({
  action: z.literal('upsert'),
  surfaceType: internalQuestionSurfaceTypeSchema,
  version: z.string().min(1),
  sourceHash: z.string().min(1),
  generatedAt: z.string().min(1),
  payload: z.unknown().refine((val) => val !== undefined && val !== null, {
    message: 'payload is required for upsert',
  }),
  expectedSourceHash: z.string().min(1).optional(),
  expectedGeneratedAt: z.string().min(1).optional(),
})

const internalQuestionSurfaceDeleteSchema = z.object({
  action: z.literal('delete'),
  surfaceType: internalQuestionSurfaceTypeSchema,
  version: z.string().min(1).optional(),
  expectedSourceHash: z.string().min(1).optional(),
  expectedGeneratedAt: z.string().min(1).optional(),
})

export const internalQuestionSurfaceActionSchema = z.discriminatedUnion('action', [
  internalQuestionSurfaceUpsertSchema,
  internalQuestionSurfaceDeleteSchema,
])
export type InternalQuestionSurfaceAction = z.infer<typeof internalQuestionSurfaceActionSchema>
