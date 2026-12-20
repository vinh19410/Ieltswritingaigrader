import { z } from 'zod'
import { essayTypeSchema } from './grading-contracts.js'

export const UPLOAD_PRESIGN_MAX_BYTES = 10_485_760 // 10 MB

export const UPLOAD_PRESIGN_ALLOWED_MIME_TYPES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
] as const

export const uploadPresignContentTypeSchema = z.enum(UPLOAD_PRESIGN_ALLOWED_MIME_TYPES)
export type UploadPresignContentType = z.infer<typeof uploadPresignContentTypeSchema>

export const uploadPresignRequestSchema = z.object({
  filename: z.string().trim().min(1).max(255),
  contentType: uploadPresignContentTypeSchema,
  sizeBytes: z.number().int().min(1).max(UPLOAD_PRESIGN_MAX_BYTES),
})
export type UploadPresignRequest = z.infer<typeof uploadPresignRequestSchema>

export const uploadPresignResponseSchema = z.object({
  uploadUrl: z.string().url(),
  objectKey: z.string().min(1),
  expiresAt: z.string().min(1),
})
export type UploadPresignResponse = z.infer<typeof uploadPresignResponseSchema>

export const fileGradingPresignedRequestSchema = z.object({
  r2UploadKey: z.string().min(1),
  filename: z.string().trim().min(1).max(255),
  contentType: uploadPresignContentTypeSchema,
  question: z.string().min(1).max(2000),
  task: z.enum(['task1', 'task2']),
  type: essayTypeSchema,
  questionId: z.string().min(1).optional(),
})
export type FileGradingPresignedRequest = z.infer<typeof fileGradingPresignedRequestSchema>
