import { and, asc, eq, gt, or } from 'drizzle-orm';
import {
  gradingResults,
  toUtcIso24,
  userProgressStats,
  type WriteBuddyD1Db,
} from '@writebuddy/db-d1';
import {
  TrackingStatsAccumulator,
  type ComputedTrackingStatsRow,
} from './tracking-accumulator';

export type { ComputedTrackingStatsRow };

const KEYSET_PAGE_SIZE = 200;

/**
 * Binding Ruling #4 — Streaming `TrackingStats` recomputation (<5 MB peak RAM).
 * - 0 in-memory `recomputeInFlight` Map.
 * - JS-branched keyset pagination (`LIMIT 200`, `ORDER BY graded_at ASC, id ASC`).
 * - ONLY selects 8 lightweight columns — NEVER selects `result_json`.
 */
export async function computeUserTrackingStats(
  db: WriteBuddyD1Db,
  userId: string,
  now: Date = new Date(),
): Promise<ComputedTrackingStatsRow> {
  const accumulator = new TrackingStatsAccumulator();
  let cursor: { gradedAt: string; id: string } | null = null;

  while (true) {
    const whereClause = cursor
      ? and(
          eq(gradingResults.userId, userId),
          or(
            gt(gradingResults.gradedAt, cursor.gradedAt),
            and(eq(gradingResults.gradedAt, cursor.gradedAt), gt(gradingResults.id, cursor.id)),
          ),
        )
      : eq(gradingResults.userId, userId);

    const page = await db
      .select({
        id: gradingResults.id,
        overallBand: gradingResults.overallBand,
        trBand: gradingResults.trBand,
        ccBand: gradingResults.ccBand,
        lrBand: gradingResults.lrBand,
        grBand: gradingResults.grBand,
        errorSummaryJson: gradingResults.errorSummaryJson,
        gradedAt: gradingResults.gradedAt,
      })
      .from(gradingResults)
      .where(whereClause)
      .orderBy(asc(gradingResults.gradedAt), asc(gradingResults.id))
      .limit(KEYSET_PAGE_SIZE);

    if (page.length === 0) break;

    for (const row of page) {
      accumulator.ingest(row);
    }

    if (page.length < KEYSET_PAGE_SIZE) break;
    const last = page[page.length - 1]!;
    cursor = { gradedAt: last.gradedAt, id: last.id };
  }

  return accumulator.finalize(userId, toUtcIso24(now));
}

export function buildTrackingStatsUpsert(db: WriteBuddyD1Db, row: ComputedTrackingStatsRow) {
  return db
    .insert(userProgressStats)
    .values(row)
    .onConflictDoUpdate({
      target: userProgressStats.userId,
      set: {
        overallBand: row.overallBand,
        firstBand: row.firstBand,
        bandImprovement: row.bandImprovement,
        statsJson: row.statsJson,
        lastUpdatedAt: row.lastUpdatedAt,
      },
    });
}
