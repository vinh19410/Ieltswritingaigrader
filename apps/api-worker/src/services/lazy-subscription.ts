import { eq } from 'drizzle-orm';
import type { MiddlewareHandler } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { subscriptions, users, type WriteBuddyD1Db } from '@writebuddy/db-d1';
import { resolveEffectiveSubscriptionRecord } from '@writebuddy/domain/subscription';
import type { AppEnv, WorkerDeps } from '../types';

export interface EffectiveSubscriptionResult {
  tier: string;
  status: string | null;
  isPro: boolean;
  endDate: string | null;
  autoRenew: boolean;
  period: string | null;
  source: 'subscription' | 'user';
}

export function isProTier(tier: string): boolean {
  return tier === 'premium' || tier === 'student';
}

/**
 * Ruling #3 — Pure-read lazy subscription expiry resolver (0 D1 writes).
 * Reads `subscriptions` first; only falls back to `users.tier` when no subscription row exists.
 */
export async function resolveEffectiveSubscription(
  db: WriteBuddyD1Db,
  userId: string,
  now: Date = new Date(),
): Promise<EffectiveSubscriptionResult> {
  const subRows = await db
    .select({
      tier: subscriptions.tier,
      status: subscriptions.status,
      endDate: subscriptions.endDate,
      autoRenew: subscriptions.autoRenew,
      period: subscriptions.period,
    })
    .from(subscriptions)
    .where(eq(subscriptions.userId, userId))
    .limit(1);

  const sub = subRows[0];
  if (sub) {
    const { effectiveTier, effectiveStatus } = resolveEffectiveSubscriptionRecord(
      {
        tier: sub.tier,
        status: sub.status,
        endDate: sub.endDate,
      },
      now,
    );

    return {
      tier: effectiveTier,
      status: effectiveStatus,
      isPro: isProTier(effectiveTier),
      endDate: sub.endDate,
      autoRenew: sub.autoRenew === 1,
      period: sub.period,
      source: 'subscription',
    };
  }

  const userRows = await db
    .select({ tier: users.tier })
    .from(users)
    .where(eq(users.authUserId, userId))
    .limit(1);

  const rawTier = userRows[0]?.tier?.trim();
  const tier = rawTier && rawTier.length > 0 ? rawTier : 'free';

  return {
    tier,
    status: null,
    isPro: isProTier(tier),
    endDate: null,
    autoRenew: false,
    period: null,
    source: 'user',
  };
}

/**
 * Pure-read middleware hook ready to gate Pro-only routes (not mounted on current CRUD routes).
 */
export function requireActiveSubscriptionHook(
  deps?: Pick<WorkerDeps, 'now'>,
): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const userId = c.get('userId');
    if (!userId) {
      throw new HTTPException(401, { message: 'Authentication required' });
    }
    const now = deps?.now ? deps.now() : new Date();
    const effective = await resolveEffectiveSubscription(c.get('db'), userId, now);
    if (!effective.isPro) {
      throw new HTTPException(403, { message: 'Active Pro subscription required' });
    }
    await next();
  };
}
