import { sql, type SQL } from 'drizzle-orm';
import type {
  LeaderboardEntry,
  LeaderboardPeriod,
  LeaderboardQuery,
  LeaderboardTab,
  LeaderboardTask,
} from '@writebuddy/contracts';
import { toUtcIso24, type WriteBuddyD1Db } from '@writebuddy/db-d1';

interface RankedLeaderboardRow {
  rank: number;
  user_id: string;
  metric: number;
  total_submissions: number;
  display_name: string | null;
  avatar_url: string | null;
}

interface CountRow {
  total: number;
}

export interface LeaderboardPageResult {
  entries: LeaderboardEntry[];
  total: number;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function getSinceIsoForPeriod(
  period: LeaderboardPeriod,
  now: Date = new Date(),
): string | null {
  if (period === 'all_time') return null;
  const days = period === 'weekly' ? 7 : 30;
  return toUtcIso24(new Date(now.getTime() - days * MS_PER_DAY));
}

export function getTaskFilterParam(task: LeaderboardTask): string | null {
  return task === 'all' ? null : task;
}

function buildGradingWhereClause(
  sinceIso: string | null,
  taskParam: string | null,
  minOverallBand?: number,
): SQL {
  const predicates: SQL[] = [];
  if (minOverallBand !== undefined) predicates.push(sql`overall_band >= ${minOverallBand}`);
  if (sinceIso !== null) predicates.push(sql`graded_at >= ${sinceIso}`);
  if (taskParam !== null) predicates.push(sql`task = ${taskParam}`);
  return predicates.length === 0 ? sql`` : sql`WHERE ${sql.join(predicates, sql` AND `)}`;
}

function buildAggregatedCte(
  tab: LeaderboardTab,
  sinceIso: string | null,
  taskParam: string | null,
): SQL {
  if (tab === 'highest_band') {
    const whereClause = buildGradingWhereClause(sinceIso, taskParam);
    return sql`
      aggregated AS (
        SELECT user_id, MAX(overall_band) AS metric, COUNT(*) AS total_submissions
        FROM grading_results
        ${whereClause}
        GROUP BY user_id
        HAVING COUNT(*) >= 3
      )
    `;
  }

  if (tab === 'most_improved') {
    const whereClause = buildGradingWhereClause(sinceIso, taskParam);
    return sql`
      ordered AS (
        SELECT
          user_id,
          FIRST_VALUE(overall_band) OVER (
            PARTITION BY user_id ORDER BY graded_at ASC, id ASC
            ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING
          ) AS first_band,
          LAST_VALUE(overall_band) OVER (
            PARTITION BY user_id ORDER BY graded_at ASC, id ASC
            ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING
          ) AS last_band,
          COUNT(*) OVER (PARTITION BY user_id) AS total_submissions
        FROM grading_results
        ${whereClause}
      ),
      aggregated AS (
        SELECT DISTINCT user_id, ROUND(last_band - first_band, 4) AS metric, total_submissions
        FROM ordered
        WHERE total_submissions >= 2 AND (last_band - first_band) >= 0
      )
    `;
  }

  const whereClause = buildGradingWhereClause(sinceIso, taskParam, 4.0);
  return sql`
    aggregated AS (
      SELECT user_id, COUNT(*) AS metric, COUNT(*) AS total_submissions
      FROM grading_results
      ${whereClause}
      GROUP BY user_id
      HAVING COUNT(*) >= 3
    )
  `;
}

function buildRankedCte(
  tab: LeaderboardTab,
  sinceIso: string | null,
  taskParam: string | null,
): SQL {
  return sql`
    WITH ${buildAggregatedCte(tab, sinceIso, taskParam)},
    ranked AS (
      SELECT
        ROW_NUMBER() OVER (ORDER BY metric DESC, total_submissions DESC, user_id ASC) AS rank,
        user_id,
        metric,
        total_submissions
      FROM aggregated
    )
  `;
}

function mapRankedRow(row: RankedLeaderboardRow): LeaderboardEntry {
  return {
    rank: Number(row.rank),
    userId: row.user_id,
    displayName: row.display_name?.trim() || 'Anonymous',
    avatarUrl: row.avatar_url ?? null,
    value: Number(row.metric),
    totalSubmissions: Number(row.total_submissions),
  };
}

export async function queryLeaderboardPage(
  db: WriteBuddyD1Db,
  query: LeaderboardQuery,
  now: Date = new Date(),
): Promise<LeaderboardPageResult> {
  const sinceIso = getSinceIsoForPeriod(query.period, now);
  const taskParam = getTaskFilterParam(query.task);
  const pageCte = buildRankedCte(query.tab, sinceIso, taskParam);
  const countCte = buildRankedCte(query.tab, sinceIso, taskParam);

  const [rows, countRow] = await Promise.all([
    db.all<RankedLeaderboardRow>(sql`
      ${pageCte}
      SELECT r.rank, r.user_id, r.metric, r.total_submissions, i.display_name, i.avatar_url
      FROM ranked r
      LEFT JOIN leaderboard_user_identities i ON i.user_id = r.user_id
      ORDER BY r.rank ASC
      LIMIT ${query.limit} OFFSET ${query.skip}
    `),
    db.get<CountRow>(sql`${countCte} SELECT COUNT(*) AS total FROM ranked`),
  ]);

  return {
    entries: rows.map(mapRankedRow),
    total: Number(countRow?.total ?? 0),
  };
}

export async function queryCurrentUserRank(
  db: WriteBuddyD1Db,
  query: LeaderboardQuery,
  userId: string,
  now: Date = new Date(),
): Promise<LeaderboardEntry | null> {
  const sinceIso = getSinceIsoForPeriod(query.period, now);
  const taskParam = getTaskFilterParam(query.task);
  const cte = buildRankedCte(query.tab, sinceIso, taskParam);

  const row = await db.get<RankedLeaderboardRow>(sql`
    ${cte}
    SELECT r.rank, r.user_id, r.metric, r.total_submissions, i.display_name, i.avatar_url
    FROM ranked r
    LEFT JOIN leaderboard_user_identities i ON i.user_id = r.user_id
    WHERE r.user_id = ${userId}
    LIMIT 1
  `);

  return row ? mapRankedRow(row) : null;
}
