import { sql } from 'drizzle-orm';
import type { WritingStreakResponse } from '@writebuddy/contracts';
import type { WriteBuddyD1Db } from '@writebuddy/db-d1';
import {
  STREAK_MIN_WORDS,
  STREAK_WEEK_SECONDS,
  STREAK_WEEK_SHIFT_SECONDS,
  buildWritingStreak,
} from '@writebuddy/domain/shared';

interface KeptWeekRow {
  week: number;
  essay_id: string;
  first_sent_at: string;
}

// Written into the query rather than bound: D1 binds numbers as REAL, and the division must drop the remainder.
const WEEK_OF_SENT_AT = sql.raw(
  `(CAST(strftime('%s', sent_at) AS INTEGER) + ${STREAK_WEEK_SHIFT_SECONDS}) / ${STREAK_WEEK_SECONDS}`,
);

/**
 * Weeks in a row with at least one graded essay of the IELTS minimum length, counted from the
 * essays themselves so that history counts and nothing can drift.
 *
 * An essay belongs to the week it was sent in. `essays.submitted_at` is written when the grading
 * is saved, which can already be the next week, so the time comes from the grading job. Both
 * essays of a Full Test share a job and keep its id with a `:task1` or `:task2` suffix. Essays
 * moved over from the old API have no job.
 */
export async function getWritingStreak(
  db: WriteBuddyD1Db,
  userId: string,
  now: Date,
): Promise<WritingStreakResponse> {
  // With MIN(), SQLite takes the other columns from the row that has the minimum.
  const rows = await db.all<KeptWeekRow>(sql`
    WITH valid_essays AS (
      SELECT e.id, COALESCE(j.created_at, e.submitted_at) AS sent_at
      FROM essays e
      JOIN grading_results r ON r.essay_id = e.id
      LEFT JOIN grading_jobs j
        ON j.id = CASE WHEN instr(e.job_id, ':') > 0
          THEN substr(e.job_id, 1, instr(e.job_id, ':') - 1)
          ELSE e.job_id END
        AND j.user_id = e.user_id
      WHERE e.user_id = ${userId}
        AND e.word_count >= CASE e.task
          WHEN 'task1' THEN ${STREAK_MIN_WORDS.task1}
          ELSE ${STREAK_MIN_WORDS.task2} END
    )
    SELECT ${WEEK_OF_SENT_AT} AS week, id AS essay_id, MIN(sent_at) AS first_sent_at
    FROM valid_essays
    GROUP BY week
  `);

  return buildWritingStreak(rows.map((row) => ({ week: row.week, submissionId: row.essay_id })), now);
}
