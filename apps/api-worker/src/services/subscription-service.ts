import { and, desc, eq, gt, inArray, lte, sql } from 'drizzle-orm';
import type {
  SubscriptionResponse,
  SubscriptionStatus,
  TransactionResponse,
} from '@writebuddy/contracts';
import {
  subscriptions,
  toUtcIso24,
  transactions,
  users,
  type WriteBuddyD1Db,
} from '@writebuddy/db-d1';
import { resolveEffectiveSubscriptionRecord } from '@writebuddy/domain/subscription';
import { safeParseJsonObject } from './grading-payload-mapper';

/**
 * Pure read (0 D1 writes) subscription status resolver.
 * Keeps Pro entitlements when `status === 'cancelled'` and `end_date > now`.
 */
export async function getUserSubscription(
  db: WriteBuddyD1Db,
  userId: string,
  now: Date = new Date(),
): Promise<SubscriptionResponse | null> {
  const rows = await db
    .select({
      tier: subscriptions.tier,
      period: subscriptions.period,
      startDate: subscriptions.startDate,
      endDate: subscriptions.endDate,
      autoRenew: subscriptions.autoRenew,
      status: subscriptions.status,
    })
    .from(subscriptions)
    .where(eq(subscriptions.userId, userId))
    .limit(1);

  const sub = rows[0];
  if (!sub) return null;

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
    period: sub.period as 'monthly' | 'yearly',
    startDate: sub.startDate,
    endDate: sub.endDate,
    autoRenew: sub.autoRenew === 1,
    status: (effectiveStatus ?? sub.status) as SubscriptionStatus,
  };
}

/**
 * Updates `auto_renew` on an active, unexpired subscription.
 * When 0 rows match and an expired `active|cancelled` row exists, opportunistically
 * persists `status = 'expired'` + `users.tier = 'free'` in 1 atomic `db.batch()`.
 */
export async function toggleSubscriptionAutoRenew(
  db: WriteBuddyD1Db,
  userId: string,
  autoRenew: boolean,
  now: Date = new Date(),
): Promise<void> {
  const nowIso = toUtcIso24(now);

  const updated = await db
    .update(subscriptions)
    .set({ autoRenew: autoRenew ? 1 : 0, updatedAt: nowIso })
    .where(
      and(
        eq(subscriptions.userId, userId),
        eq(subscriptions.status, 'active'),
        gt(subscriptions.endDate, nowIso),
      ),
    )
    .returning({ id: subscriptions.id });

  if (updated.length > 0) return;

  const expiredRows = await db
    .select({ id: subscriptions.id })
    .from(subscriptions)
    .where(
      and(
        eq(subscriptions.userId, userId),
        inArray(subscriptions.status, ['active', 'cancelled']),
        lte(subscriptions.endDate, nowIso),
      ),
    )
    .limit(1);

  if (expiredRows.length === 0) return;

  await db.batch([
    db
      .update(subscriptions)
      .set({ status: 'expired', autoRenew: 0, updatedAt: nowIso })
      .where(
        and(
          eq(subscriptions.userId, userId),
          inArray(subscriptions.status, ['active', 'cancelled']),
          lte(subscriptions.endDate, nowIso),
        ),
      ),
    db
      .update(users)
      .set({ tier: 'free', updatedAt: nowIso })
      .where(
        and(
          eq(users.authUserId, userId),
          sql`NOT EXISTS (SELECT 1 FROM subscriptions WHERE user_id = ${userId} AND status IN ('active', 'cancelled') AND end_date > ${nowIso})`,
        ),
      ),
  ]);
}

export async function cancelUserSubscription(
  db: WriteBuddyD1Db,
  userId: string,
  now: Date = new Date(),
): Promise<void> {
  const nowIso = toUtcIso24(now);

  await db
    .update(subscriptions)
    .set({ status: 'cancelled', autoRenew: 0, updatedAt: nowIso })
    .where(
      and(
        eq(subscriptions.userId, userId),
        eq(subscriptions.status, 'active'),
        gt(subscriptions.endDate, nowIso),
      ),
    );
}

export async function getUserTransactions(
  db: WriteBuddyD1Db,
  userId: string,
): Promise<TransactionResponse[]> {
  const rows = await db
    .select({
      id: transactions.id,
      amount: transactions.amount,
      orderCode: transactions.orderCode,
      transactionDate: transactions.transactionDate,
      rawPayloadJson: transactions.rawPayloadJson,
    })
    .from(transactions)
    .where(and(eq(transactions.userId, userId), eq(transactions.status, 'activated')))
    .orderBy(desc(transactions.transactionDate))
    .limit(50);

  return rows.map((row) => {
    const parsed = safeParseJsonObject(row.rawPayloadJson);
    return {
      id: row.id,
      amount: row.amount,
      orderCode: row.orderCode ?? '',
      transactionDate: row.transactionDate,
      bankGateway: typeof parsed.gateway === 'string' ? parsed.gateway : '',
    };
  });
}
