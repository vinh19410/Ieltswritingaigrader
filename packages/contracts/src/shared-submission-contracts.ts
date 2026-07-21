import { z } from 'zod'
import {
  essaySubmissionSchema,
  essayTypeSchema,
  gradingResponseSchema,
} from './grading-contracts.js'
import { paginatedResponseSchema } from './submission-history-contracts.js'

export const shareStatusSchema = z.enum(['active', 'disabled'])
export type ShareStatus = z.infer<typeof shareStatusSchema>

export const updateSubmissionShareSchema = z.object({
  enabled: z.boolean(),
})
export type UpdateSubmissionShare = z.infer<typeof updateSubmissionShareSchema>

export const submissionShareStateSchema = z.object({
  enabled: z.boolean(),
  shareToken: z.string().optional(),
  shareUrlPath: z.string().optional(),
  updatedAt: z.string().optional(),
})
export type SubmissionShareState = z.infer<typeof submissionShareStateSchema>

/** Viewer-facing grading payload: same visible fields as owner, never submissionId. */
export const sharedGradingResultSchema = gradingResponseSchema
  .omit({ essay: true, submissionId: true })
  .strict()

export type SharedGradingResult = z.infer<typeof sharedGradingResultSchema>

export const sharedSubmissionEssaySchema = z.object({
  content: z.string(),
  question: z.string(),
  task: z.enum(['task1', 'task2']),
  type: essayTypeSchema,
  questionId: z.string().optional(),
})

export const sharedSubmissionSchema = z.object({
  shareToken: z.string().min(1),
  canComment: z.boolean(),
  essay: sharedSubmissionEssaySchema,
  wordCount: z.number(),
  submittedAt: z.string(),
  gradingResult: sharedGradingResultSchema.nullable(),
})
export type SharedSubmission = z.infer<typeof sharedSubmissionSchema>

export const shareCommentIdentityModeSchema = z.enum(['public', 'anonymous'])
export type ShareCommentIdentityMode = z.infer<typeof shareCommentIdentityModeSchema>

export const createShareCommentSchema = z.object({
  content: z.string().trim().min(1).max(2000),
  identityMode: shareCommentIdentityModeSchema,
})
export type CreateShareComment = z.infer<typeof createShareCommentSchema>

export const updateShareCommentSchema = z.object({
  content: z.string().trim().min(1).max(2000),
})
export type UpdateShareComment = z.infer<typeof updateShareCommentSchema>

export const shareCommentSchema = z.object({
  id: z.string().min(1),
  content: z.string(),
  identityMode: shareCommentIdentityModeSchema,
  displayName: z.string().optional(),
  avatarUrl: z.string().nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
  isMine: z.boolean(),
})
export type ShareComment = z.infer<typeof shareCommentSchema>

export const shareCommentListSchema = paginatedResponseSchema(shareCommentSchema)
export type ShareCommentList = z.infer<typeof shareCommentListSchema>

/** URL-safe opaque token with >= 128 bits of entropy (16 random bytes). */
export function createShareToken(randomBytes: (size: number) => Uint8Array = defaultRandomBytes): string {
  const bytes = randomBytes(16)
  return base64UrlEncode(bytes)
}

export function buildShareUrlPath(shareToken: string): string {
  return `/shared/${shareToken}`
}

function defaultRandomBytes(size: number): Uint8Array {
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    const out = new Uint8Array(size)
    globalThis.crypto.getRandomValues(out)
    return out
  }
  throw new Error('Secure random source unavailable')
}

function base64UrlEncode(bytes: Uint8Array): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
  let output = ''
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i] ?? 0
    const b = bytes[i + 1] ?? 0
    const c = bytes[i + 2] ?? 0
    const triple = (a << 16) | (b << 8) | c
    output += alphabet[(triple >> 18) & 63]
    output += alphabet[(triple >> 12) & 63]
    output += i + 1 < bytes.length ? alphabet[(triple >> 6) & 63] : ''
    output += i + 2 < bytes.length ? alphabet[triple & 63] : ''
  }
  return output
}

// Keep essaySubmissionSchema import used for type alignment documentation.
void essaySubmissionSchema
