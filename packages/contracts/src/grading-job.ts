import { z } from 'zod'

export const gradingJobKindSchema = z.enum(['single', 'from_file', 'full_test', 'rewrite'])
export type GradingJobKind = z.infer<typeof gradingJobKindSchema>

export const gradingJobStatusSchema = z.enum(['queued', 'running', 'completed', 'failed'])
export type GradingJobStatus = z.infer<typeof gradingJobStatusSchema>

/**
 * 202 Accepted response from async grading endpoints.
 * Permits all 4 statuses so idempotency replay of an already-running or
 * already-completed job parses cleanly on the client.
 */
export const gradingJobAcceptedResponseSchema = z.object({
  jobId: z.string().min(1),
  status: gradingJobStatusSchema,
})
export type GradingJobAcceptedResponse = z.infer<typeof gradingJobAcceptedResponseSchema>

/**
 * Response for `GET /grading/jobs/:id`.
 */
export const gradingJobPollResponseSchema = z.object({
  jobId: z.string().min(1),
  kind: gradingJobKindSchema.optional(),
  status: gradingJobStatusSchema,
  result: z.unknown().optional(),
  errorCode: z.string().nullish(),
  errorMessage: z.string().nullish(),
})
export type GradingJobPollResponse = z.infer<typeof gradingJobPollResponseSchema>
