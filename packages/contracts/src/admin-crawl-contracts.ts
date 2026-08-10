import { z } from 'zod'

/**
 * Response for `POST /admin/questions/crawl`.
 *
 * Note: when a run is already in progress, the endpoint throws a NestJS
 * `ConflictException` (HTTP 409) instead of returning this shape — the
 * global exception filter wraps that body as `{ ok: false, ...body }`. The
 * 202 (kick-off) path below is NOT wrapped.
 */
export const adminCrawlTriggerResponseSchema = z.object({
  started: z.boolean(),
  running: z.boolean(),
})
export type AdminCrawlTriggerResponse = z.infer<typeof adminCrawlTriggerResponseSchema>

/**
 * YouPass watermark-removal + R2 upload metrics for one crawl run.
 * `attempted` includes R2 HEAD hits (`skippedExisting`) — see
 * guard-image-failure-rate.ts in the API for why the failure ratio is NOT
 * computed against this raw `attempted` count.
 */
export const crawlRunImageStatsDtoSchema = z.object({
  attempted: z.number(),
  processed: z.number(),
  failures: z.number(),
  skippedExisting: z.number(),
})
export type CrawlRunImageStatsDTO = z.infer<typeof crawlRunImageStatsDtoSchema>

/**
 * Admin-safe projection of a `crawl_runs` document. MUST NOT include
 * `orphanCandidates` (raw array with `sourceUrl`/`publishedHash`/`newHash`),
 * `contentHash`, or `rawPayload` — same no-internal-fields principle as
 * `adminWritingQuestionResponseSchema`.
 */
export const crawlRunSummaryDtoSchema = z.object({
  source: z.string(),
  status: z.enum(['success', 'failed']),
  read: z.number(),
  valid: z.number(),
  invalid: z.number(),
  inserted: z.number(),
  updated: z.number(),
  orphanCandidatesCount: z.number(),
  triggeredBy: z.string().optional(),
  startedAt: z.string(),
  finishedAt: z.string(),
  error: z.string().optional(),
  imageStats: crawlRunImageStatsDtoSchema.optional(),
})
export type CrawlRunSummaryDTO = z.infer<typeof crawlRunSummaryDtoSchema>

/** Response for `GET /admin/questions/crawl-status`. */
export const adminCrawlStatusResponseSchema = z.object({
  running: z.boolean(),
  lastRun: crawlRunSummaryDtoSchema.nullable(),
})
export type AdminCrawlStatusResponse = z.infer<typeof adminCrawlStatusResponseSchema>
