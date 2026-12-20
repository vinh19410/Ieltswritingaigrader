import { sql, type SQL } from 'drizzle-orm';
import { HTTPException } from 'hono/http-exception';
import type { UsageStatEntry, UsageStatsResponse } from '@writebuddy/contracts';
import { toUtcIso24, type WriteBuddyD1Db } from '@writebuddy/db-d1';
import { computeCost } from '@writebuddy/domain';

interface UsageStatSqlRow {
  date: string;
  model: string;
  call_count: number;
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
}

export interface AdminUsageStatsParams {
  from?: string;
  to?: string;
  model?: string;
}

export function parseUsageStatsDateParam(
  raw: string | undefined,
  field: 'from' | 'to',
): string | undefined {
  if (!raw) return undefined;
  try {
    return toUtcIso24(new Date(raw));
  } catch {
    throw new HTTPException(400, { message: `Invalid "${field}" date format` });
  }
}

/**
 * Translates legacy MongoDB `ai_usage_logs` `.aggregate()` #6 to D1 SQL.
 * Groups by UTC calendar day (`substr(created_at, 1, 10)`) and `model`,
 * ordered by date DESC, model ASC.
 */
export async function getAdminUsageStats(
  db: WriteBuddyD1Db,
  params: AdminUsageStatsParams,
): Promise<UsageStatsResponse> {
  const predicates: SQL[] = [];

  const fromIso = parseUsageStatsDateParam(params.from, 'from');
  if (fromIso) {
    predicates.push(sql`created_at >= ${fromIso}`);
  }
  const toIso = parseUsageStatsDateParam(params.to, 'to');
  if (toIso) {
    predicates.push(sql`created_at <= ${toIso}`);
  }
  if (params.model) {
    predicates.push(sql`model = ${params.model}`);
  }

  const whereClause =
    predicates.length > 0 ? sql`WHERE ${sql.join(predicates, sql` AND `)}` : sql``;

  const rows = await db.all<UsageStatSqlRow>(sql`
    SELECT
      substr(created_at, 1, 10) AS date,
      model,
      COUNT(*) AS call_count,
      COALESCE(SUM(prompt_tokens), 0) AS prompt_tokens,
      COALESCE(SUM(completion_tokens), 0) AS completion_tokens,
      COALESCE(SUM(total_tokens), 0) AS total_tokens
    FROM ai_usage_logs
    ${whereClause}
    GROUP BY substr(created_at, 1, 10), model
    ORDER BY date DESC, model ASC
  `);

  const stats: UsageStatEntry[] = rows.map((row) => {
    const callCount = Number(row.call_count ?? 0);
    const promptTokens = Number(row.prompt_tokens ?? 0);
    const completionTokens = Number(row.completion_tokens ?? 0);
    const totalTokens = Number(row.total_tokens ?? 0);

    return {
      date: row.date,
      model: row.model,
      callCount,
      promptTokens,
      completionTokens,
      totalTokens,
      estimatedCostUsd: computeCost(row.model, promptTokens, completionTokens),
    };
  });

  const totals = stats.reduce(
    (acc, entry) => ({
      callCount: acc.callCount + entry.callCount,
      totalTokens: acc.totalTokens + entry.totalTokens,
      estimatedCostUsd: acc.estimatedCostUsd + entry.estimatedCostUsd,
    }),
    { callCount: 0, totalTokens: 0, estimatedCostUsd: 0 },
  );

  return { stats, totals };
}
