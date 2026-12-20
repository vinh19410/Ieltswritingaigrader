import { desc, eq, inArray } from 'drizzle-orm';
import { HTTPException } from 'hono/http-exception';
import type {
  AdminCrawlStatusResponse,
  AdminCrawlTriggerResponse,
  CrawlRunImageStatsDTO,
  CrawlRunSummaryDTO,
} from '@writebuddy/contracts';
import { crawlRuns, type WriteBuddyD1Db } from '@writebuddy/db-d1';
import type { WorkerEnv } from '../env';
import type { WorkerDeps } from '../types';

type CrawlRunRow = typeof crawlRuns.$inferSelect;

const MAX_ERROR_LENGTH = 200;
const RUNNING_WINDOW_MS = 30 * 60 * 1000;
const URI_PATTERN = /\b(?:https?|mongodb(?:\+srv)?):\/\/\S+/gi;

function sanitizeError(error: string | undefined): string | undefined {
  if (!error) return undefined;
  const withoutUris = error.replace(URI_PATTERN, '[redacted]');
  return withoutUris.length > MAX_ERROR_LENGTH
    ? `${withoutUris.slice(0, MAX_ERROR_LENGTH)}…`
    : withoutUris;
}

function parseJsonRecord(raw: string | null): Record<string, unknown> {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function parseOrphanCount(raw: string | null, stats: Record<string, unknown>): number {
  if (raw) {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.length;
    } catch {
      // Fall back to stats count below.
    }
  }
  return typeof stats.orphanCandidatesCount === 'number' ? stats.orphanCandidatesCount : 0;
}

function parseImageStats(raw: unknown): CrawlRunImageStatsDTO | undefined {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return undefined;
  const obj = raw as Record<string, unknown>;
  if (
    typeof obj.attempted === 'number' &&
    typeof obj.processed === 'number' &&
    typeof obj.failures === 'number' &&
    typeof obj.skippedExisting === 'number'
  ) {
    return {
      attempted: obj.attempted,
      processed: obj.processed,
      failures: obj.failures,
      skippedExisting: obj.skippedExisting,
    };
  }
  return undefined;
}

function num(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

/**
 * Maps a D1 `crawl_runs` row to the admin-safe `CrawlRunSummaryDTO`.
 * Zero crawler imports; redacts http(s):// and mongodb(+srv):// URIs in `error`,
 * truncates to 200 chars, and never exposes raw `orphanCandidates[]`.
 */
export function mapCrawlRunRowToDto(row: CrawlRunRow): CrawlRunSummaryDTO {
  const stats = parseJsonRecord(row.statsJson);
  const rawError = typeof stats.error === 'string' ? stats.error : undefined;
  const triggeredBy = typeof stats.triggeredBy === 'string' ? stats.triggeredBy : undefined;
  const imageStats = parseImageStats(stats.imageStats);

  return {
    source: typeof stats.source === 'string' && stats.source ? stats.source : 'youpass',
    status: row.status === 'failed' ? 'failed' : 'success',
    read: num(stats.read),
    valid: num(stats.valid),
    invalid: num(stats.invalid),
    inserted: num(stats.inserted),
    updated: num(stats.updated),
    orphanCandidatesCount: parseOrphanCount(row.orphanCandidatesJson, stats),
    ...(triggeredBy ? { triggeredBy } : {}),
    startedAt: row.startedAt,
    finishedAt: row.finishedAt ?? row.startedAt,
    ...(rawError ? { error: sanitizeError(rawError) } : {}),
    ...(imageStats ? { imageStats } : {}),
  };
}

export async function hasRecentRunningCrawl(
  db: WriteBuddyD1Db,
  now: Date = new Date(),
): Promise<boolean> {
  const rows = await db
    .select({ startedAt: crawlRuns.startedAt })
    .from(crawlRuns)
    .where(eq(crawlRuns.status, 'running'))
    .orderBy(desc(crawlRuns.startedAt))
    .limit(1);

  const latest = rows[0];
  if (!latest) return false;
  const startedMs = Date.parse(latest.startedAt);
  if (Number.isNaN(startedMs)) return false;
  return now.getTime() - startedMs < RUNNING_WINDOW_MS;
}

export async function getAdminCrawlStatus(
  db: WriteBuddyD1Db,
  now: Date = new Date(),
): Promise<AdminCrawlStatusResponse> {
  const [running, lastRows] = await Promise.all([
    hasRecentRunningCrawl(db, now),
    db
      .select()
      .from(crawlRuns)
      .where(inArray(crawlRuns.status, ['success', 'failed']))
      .orderBy(desc(crawlRuns.finishedAt), desc(crawlRuns.startedAt))
      .limit(1),
  ]);

  const last = lastRows[0];
  return {
    running,
    lastRun: last ? mapCrawlRunRowToDto(last) : null,
  };
}

export async function triggerAdminCrawlDispatch(
  db: WriteBuddyD1Db,
  env: WorkerEnv,
  userId: string,
  deps?: WorkerDeps,
): Promise<{ status: 202 | 409; body: AdminCrawlTriggerResponse }> {
  const now = deps?.now ? deps.now() : new Date();
  if (await hasRecentRunningCrawl(db, now)) {
    return { status: 409, body: { started: false, running: true } };
  }

  const token = env.GITHUB_WORKFLOW_DISPATCH_TOKEN?.trim();
  const repo = env.GITHUB_REPO?.trim();
  if (!token || !repo) {
    throw new HTTPException(503, {
      message:
        'Crawl dispatch chưa được cấu hình: cần thiết lập GITHUB_WORKFLOW_DISPATCH_TOKEN và GITHUB_REPO để kích hoạt GitHub Actions workflow crawl-youpass.yml',
    });
  }

  const ref = env.GITHUB_WORKFLOW_REF?.trim() || 'main';
  const fetchImpl = deps?.fetchFn ?? fetch;
  const url = `https://api.github.com/repos/${repo}/actions/workflows/crawl-youpass.yml/dispatches`;
  const response = await fetchImpl(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
      'User-Agent': 'writebuddy-api-worker',
    },
    body: JSON.stringify({ ref, inputs: { triggered_by: userId } }),
  });

  if (!response.ok) {
    throw new HTTPException(502, {
      message: `GitHub Actions workflow dispatch failed (HTTP ${response.status})`,
    });
  }

  return { status: 202, body: { started: true, running: true } };
}
