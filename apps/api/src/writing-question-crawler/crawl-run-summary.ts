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
}

// `result` is undefined on the failed path (guard/crawl/import threw before
// producing an importer summary) — the numeric fields default to 0 then.
export function buildSummary(
  startedAt: Date,
  result: RunWritingQuestionImportResult | undefined,
  orphanCandidates: OrphanCandidate[],
  status: 'success' | 'failed',
  source: string,
  error?: string,
  perTask?: CrawlRunPerTaskSummary[],
): CrawlRunSummary {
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
  };
}
