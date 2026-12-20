import { leaderboardResponseSchema, type LeaderboardQuery } from '@writebuddy/contracts';
import type { LeaderboardPageResult } from './leaderboard-sql';

export const LEADERBOARD_CACHE_TTL_SECONDS = 300;

export function buildLeaderboardCacheKey(query: LeaderboardQuery): string {
  return `lb:${query.tab}:${query.period}:${query.task}:${query.skip}:${query.limit}`;
}

export async function getCachedLeaderboard(
  kv: KVNamespace | undefined,
  key: string,
): Promise<LeaderboardPageResult | null> {
  if (!kv) return null;
  try {
    const raw = await kv.get(key);
    if (!raw) return null;
    const json: unknown = JSON.parse(raw);
    if (typeof json !== 'object' || json === null) return null;
    const candidate = json as { entries?: unknown; total?: unknown };
    const parsed = leaderboardResponseSchema.safeParse({
      entries: candidate.entries,
      currentUser: null,
      total: candidate.total,
    });
    if (!parsed.success) return null;
    return { entries: parsed.data.entries, total: parsed.data.total };
  } catch (err) {
    console.warn('Leaderboard KV read failed:', err instanceof Error ? err.message : String(err));
    return null;
  }
}

export async function setCachedLeaderboard(
  kv: KVNamespace | undefined,
  key: string,
  value: LeaderboardPageResult,
): Promise<void> {
  if (!kv) return;
  try {
    await kv.put(key, JSON.stringify(value), {
      expirationTtl: LEADERBOARD_CACHE_TTL_SECONDS,
    });
  } catch (err) {
    console.warn('Leaderboard KV write failed:', err instanceof Error ? err.message : String(err));
  }
}
