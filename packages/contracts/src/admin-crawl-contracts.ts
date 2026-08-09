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
})
export type CrawlRunSummaryDTO = z.infer<typeof crawlRunSummaryDtoSchema>

/** Response for `GET /admin/questions/crawl-status`. */
export const adminCrawlStatusResponseSchema = z.object({
  running: z.boolean(),
  lastRun: crawlRunSummaryDtoSchema.nullable(),
})
export type AdminCrawlStatusResponse = z.infer<typeof adminCrawlStatusResponseSchema>
