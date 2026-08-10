// Types + builder for the crawl_runs summary document. Merges the importer
// summary and the orphan report into one persisted record so admins/cron
// logs can see what a run did without querying Mongo directly.

import type { RunWritingQuestionImportResult } from '../writing-question-importer/run-writing-question-import';

export interface OrphanCandidate {
  sourceUrl: string;
  publishedHash: string;
  newHash: string;
}

export interface CrawlRunPerTaskSummary {
  task: string;
  read: number;
}

// Image-pipeline metrics for the YouPass watermark-removal + R2 upload step
// (see enrich-with-r2-images.ts). `attempted` counts every YouPass-hosted
// image the run looked at, INCLUDING HEAD hits (`skippedExisting`) — the
// failure-rate guard (guard-image-failure-rate.ts) deliberately excludes
// `skippedExisting` from its denominator so a steady-state, mostly-cached run
// doesn't dilute a real Cloudflare-block/schema-drift failure spike.
export interface ImageStats {
  attempted: number;
  processed: number;
  failures: number;
  skippedExisting: number;
}

export interface CrawlRunSummary {
  startedAt: Date;
  finishedAt: Date;
  status: 'success' | 'failed';
  source: string;
  read: number;
  valid: number;
  invalid: number;
  inserted: number;
  updated: number;
  perTask?: CrawlRunPerTaskSummary[];
  orphanCandidates: OrphanCandidate[];
  error?: string;
  triggeredBy?: string;
  imageStats?: ImageStats;
}

export interface BuildSummaryArgs {
  startedAt: Date;
  // `result` is undefined on the failed path (guard/crawl/import threw before
  // producing an importer summary) — the numeric fields default to 0 then.
  result?: RunWritingQuestionImportResult;
  orphanCandidates: OrphanCandidate[];
  status: 'success' | 'failed';
  source: string;
  error?: string;
  perTask?: CrawlRunPerTaskSummary[];
  triggeredBy?: string;
  imageStats?: ImageStats;
}

// Options-object param (not 7 positional args): keeps `triggeredBy` — and any
// future field — from silently landing in the wrong slot on one call site but
// not the other (both the success and failed branches must carry it).
export function buildSummary(args: BuildSummaryArgs): CrawlRunSummary {
  const {
    startedAt,
    result,
    orphanCandidates,
    status,
    source,
    error,
    perTask,
    triggeredBy,
    imageStats,
  } = args;
  return {
    startedAt,
    finishedAt: new Date(),
    status,
    source,
    read: result?.summary.read ?? 0,
    valid: result?.summary.valid ?? 0,
    invalid: result?.summary.invalid ?? 0,
    inserted: result?.summary.inserted ?? 0,
    updated: result?.summary.updated ?? 0,
    perTask,
    orphanCandidates,
    error,
    triggeredBy,
    imageStats,
  };
}
