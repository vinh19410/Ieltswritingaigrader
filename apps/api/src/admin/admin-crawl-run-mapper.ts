// Pure mapper: internal `CrawlRunSummary` (crawl_runs document) -> the
// admin-safe `CrawlRunSummaryDTO` contract. Keeps the same no-internal-fields
// principle as `adminWritingQuestionResponseSchema`: no `orphanCandidates[]`
// (would leak `sourceUrl`/`publishedHash`/`newHash`), no `contentHash`, no
// `rawPayload`. Also sanitizes `error` — a raw crawl/import error message can
// contain the YouPass source URL or the Mongo connection URI, neither of
// which should reach the admin UI verbatim.

import type { CrawlRunSummaryDTO } from '@writebuddy/contracts';
import type { CrawlRunSummary } from '../writing-question-crawler/crawl-run-summary';

const MAX_ERROR_LENGTH = 200;
// Matches http(s):// and mongodb(+srv):// URIs so they can be redacted before
// the error reaches the admin UI.
const URI_PATTERN = /\b(?:https?|mongodb(?:\+srv)?):\/\/\S+/gi;

export function toCrawlRunDto(summary: CrawlRunSummary): CrawlRunSummaryDTO {
  return {
    source: summary.source,
    status: summary.status,
    read: summary.read,
    valid: summary.valid,
    invalid: summary.invalid,
    inserted: summary.inserted,
    updated: summary.updated,
    orphanCandidatesCount: summary.orphanCandidates.length,
    triggeredBy: summary.triggeredBy,
    startedAt: summary.startedAt.toISOString(),
    finishedAt: summary.finishedAt.toISOString(),
    error: sanitizeError(summary.error),
    imageStats: summary.imageStats,
  };
}

function sanitizeError(error: string | undefined): string | undefined {
  if (!error) return undefined;
  const withoutUris = error.replace(URI_PATTERN, '[redacted]');
  return withoutUris.length > MAX_ERROR_LENGTH
    ? `${withoutUris.slice(0, MAX_ERROR_LENGTH)}…`
    : withoutUris;
}
