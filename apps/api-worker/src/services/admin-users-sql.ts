import { sql } from 'drizzle-orm';
import type { WriteBuddyD1Db } from '@writebuddy/db-d1';

export interface LatestGradeRow {
  userId: string;
  overallBand: number | null;
  lastGradedAt: string | null;
}

interface GradedUserPageSqlRow {
  user_id: string;
  overall_band: number | null;
  last_graded_at: string | null;
  total_count: number;
}

interface CountSqlRow {
  total: number;
}

/**
 * Binding Ruling #4:
 * Filters up to 500 Clerk user IDs using `json_each(?1)` (EXACTLY 1 bound param
 * for the entire ID array — never `IN (?, ?, ...)` which breaks D1's 100-param limit),
 * paired with `ROW_NUMBER() OVER (PARTITION BY g.user_id ORDER BY g.graded_at DESC, g.id DESC)`
 * and `COUNT(*) OVER() AS total_count`.
 */
export async function queryGradedUsersPage(
  db: WriteBuddyD1Db,
  options: {
    filterIds?: string[];
    sort: 'lastGradedAt' | 'overallBand';
    limit: number;
    offset: number;
  },
): Promise<{ rows: LatestGradeRow[]; total: number }> {
  const { filterIds, sort, limit, offset } = options;
  if (filterIds && filterIds.length === 0) {
    return { rows: [], total: 0 };
  }

  const orderClause =
    sort === 'overallBand'
      ? sql`ORDER BY overall_band DESC, user_id ASC`
      : sql`ORDER BY last_graded_at DESC, user_id ASC`;

  const sqlRows = filterIds
    ? await db.all<GradedUserPageSqlRow>(sql`
        WITH filtered_ids AS (
          SELECT value AS user_id FROM json_each(${JSON.stringify(filterIds)})
        ),
        latest_grades AS (
          SELECT
            g.user_id,
            g.overall_band,
            g.graded_at AS last_graded_at,
            ROW_NUMBER() OVER (PARTITION BY g.user_id ORDER BY g.graded_at DESC, g.id DESC) AS rn
          FROM grading_results g
          INNER JOIN filtered_ids f ON f.user_id = g.user_id
        )
        SELECT user_id, overall_band, last_graded_at, COUNT(*) OVER() AS total_count
        FROM latest_grades
        WHERE rn = 1
        ${orderClause}
        LIMIT ${limit} OFFSET ${offset}
      `)
    : await db.all<GradedUserPageSqlRow>(sql`
        WITH latest_grades AS (
          SELECT
            g.user_id,
            g.overall_band,
            g.graded_at AS last_graded_at,
            ROW_NUMBER() OVER (PARTITION BY g.user_id ORDER BY g.graded_at DESC, g.id DESC) AS rn
          FROM grading_results g
        )
        SELECT user_id, overall_band, last_graded_at, COUNT(*) OVER() AS total_count
        FROM latest_grades
        WHERE rn = 1
        ${orderClause}
        LIMIT ${limit} OFFSET ${offset}
      `);

  let total = sqlRows[0] ? Number(sqlRows[0].total_count) : 0;
  if (sqlRows.length === 0 && offset > 0) {
    const countRow = filterIds
      ? await db.get<CountSqlRow>(sql`
          SELECT COUNT(DISTINCT g.user_id) AS total
          FROM grading_results g
          INNER JOIN json_each(${JSON.stringify(filterIds)}) f ON f.value = g.user_id
        `)
      : await db.get<CountSqlRow>(sql`
          SELECT COUNT(DISTINCT user_id) AS total FROM grading_results
        `);
    total = Number(countRow?.total ?? 0);
  }

  return {
    rows: sqlRows.map((row) => ({
      userId: row.user_id,
      overallBand: typeof row.overall_band === 'number' ? row.overall_band : null,
      lastGradedAt: row.last_graded_at ?? null,
    })),
    total,
  };
}

/**
 * Loads each user's latest grade via `json_each(?1)` (1 bound param).
 */
export async function loadLatestGradesByUserIds(
  db: WriteBuddyD1Db,
  userIds: string[],
): Promise<Map<string, LatestGradeRow>> {
  const map = new Map<string, LatestGradeRow>();
  if (userIds.length === 0) return map;

  const rows = await db.all<Omit<GradedUserPageSqlRow, 'total_count'>>(sql`
    WITH filtered_ids AS (
      SELECT value AS user_id FROM json_each(${JSON.stringify(userIds)})
    ),
    latest_grades AS (
      SELECT
        g.user_id,
        g.overall_band,
        g.graded_at AS last_graded_at,
        ROW_NUMBER() OVER (PARTITION BY g.user_id ORDER BY g.graded_at DESC, g.id DESC) AS rn
      FROM grading_results g
      INNER JOIN filtered_ids f ON f.user_id = g.user_id
    )
    SELECT user_id, overall_band, last_graded_at
    FROM latest_grades
    WHERE rn = 1
  `);

  for (const row of rows) {
    map.set(row.user_id, {
      userId: row.user_id,
      overallBand: typeof row.overall_band === 'number' ? row.overall_band : null,
      lastGradedAt: row.last_graded_at ?? null,
    });
  }
  return map;
}
