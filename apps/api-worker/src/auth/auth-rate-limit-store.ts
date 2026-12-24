import { authRateLimits, type WriteBuddyD1Db } from '@writebuddy/db-d1';
import type { BetterAuthOptions } from 'better-auth';
import { eq, lte, or, lt, sql } from 'drizzle-orm';
import { describeError } from './auth-logger';

type RateLimitStorage = NonNullable<NonNullable<BetterAuthOptions['rateLimit']>['customStorage']>;

/** Reset links carry a token in the path; one visitor must not get a counter per token. */
function normalizeKey(key: string): string {
  return key.replace(/\|\/reset-password\/.+$/, '|/reset-password/:token');
}

/**
 * Fixed-window counters in D1. Better Auth's own database storage moves the
 * window forward on every accepted request, so an address that never pauses is
 * blocked sooner or later even at a low rate, which a school behind one IP hits.
 */
export function createRateLimitStore(db: WriteBuddyD1Db): RateLimitStorage {
  const pruneFinishedWindows = async (now: number) => {
    try {
      await db.delete(authRateLimits).where(lte(authRateLimits.resetAt, now));
    } catch (err) {
      // Stale rows are harmless; the next new window tries again.
      console.warn('[auth] Could not prune rate limit rows:', describeError(err));
    }
  };

  return {
    consume: async (rawKey, { window, max }) => {
      const key = normalizeKey(rawKey);
      const now = Date.now();
      const finished = lte(authRateLimits.resetAt, now);

      // One statement decides and counts, so simultaneous requests cannot slip
      // past the limit. A blocked request matches no row and writes nothing.
      const [counted] = await db
        .insert(authRateLimits)
        .values({ key, count: 1, resetAt: now + window * 1000 })
        .onConflictDoUpdate({
          target: authRateLimits.key,
          set: {
            count: sql`CASE WHEN ${finished} THEN 1 ELSE ${authRateLimits.count} + 1 END`,
            resetAt: sql`CASE WHEN ${finished} THEN excluded.reset_at ELSE ${authRateLimits.resetAt} END`,
          },
          setWhere: or(finished, lt(authRateLimits.count, max)),
        })
        .returning({ count: authRateLimits.count });

      if (counted) {
        if (counted.count === 1) await pruneFinishedWindows(now);
        return { allowed: true, retryAfter: null };
      }

      const blocked = await db
        .select({ resetAt: authRateLimits.resetAt })
        .from(authRateLimits)
        .where(eq(authRateLimits.key, key))
        .get();
      const waitMs = blocked ? blocked.resetAt - now : 0;
      return { allowed: false, retryAfter: Math.max(1, Math.ceil(waitMs / 1000)) };
    },
  };
}
