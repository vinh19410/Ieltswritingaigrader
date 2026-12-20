import { and, eq, inArray, ne, sql } from 'drizzle-orm';
import {
  orders,
  subscriptions,
  toUtcIso24,
  transactions,
  users,
  type WriteBuddyD1Db,
} from '@writebuddy/db-d1';
import type { WorkerEnv } from '../env';

const DAY_MS = 24 * 60 * 60 * 1000;

export interface ActivatableOrder {
  id: string;
  userId: string;
  orderCode: string;
  amount: number;
  tier: string;
  period: string;
}

/**
 * Pre-reads `subscriptions` for +30d/+365d stacking (active && end_date > now),
 * then executes all 4 activation mutations in 1 atomic `db.batch()`, followed by
 * best-effort DO `markPaid()` and `payment.receipt` queue dispatch.
 */
export async function activateOrderAtomically(
  db: WriteBuddyD1Db,
  env: WorkerEnv,
  sepayId: string,
  order: ActivatableOrder,
  now: Date,
  nowIso: string,
): Promise<void> {
  const periodDays = order.period === 'yearly' ? 365 : 30;
  const periodMs = periodDays * DAY_MS;
  const freshEndDate = toUtcIso24(new Date(now.getTime() + periodMs));

  const existingSubRows = await db
    .select({ status: subscriptions.status, endDate: subscriptions.endDate })
    .from(subscriptions)
    .where(eq(subscriptions.userId, order.userId))
    .limit(1);

  const existingSub = existingSubRows[0];
  const stackedEndDate =
    existingSub && existingSub.status === 'active' && existingSub.endDate > nowIso
      ? toUtcIso24(new Date(new Date(existingSub.endDate).getTime() + periodMs))
      : freshEndDate;

  await db.batch([
    db
      .update(transactions)
      .set({
        status: 'activated',
        orderId: order.id,
        userId: order.userId,
        orderCode: order.orderCode,
        updatedAt: nowIso,
      })
      .where(and(eq(transactions.sepayId, sepayId), ne(transactions.status, 'activated'))),
    db
      .update(orders)
      .set({ status: 'completed', completedAt: nowIso })
      .where(
        and(
          eq(orders.id, order.id),
          inArray(orders.status, ['pending', 'expired', 'cancelled']),
        ),
      ),
    db
      .insert(subscriptions)
      .values({
        id: crypto.randomUUID(),
        userId: order.userId,
        tier: order.tier,
        period: order.period,
        status: 'active',
        startDate: nowIso,
        endDate: freshEndDate,
        autoRenew: 1,
        updatedAt: nowIso,
      })
      .onConflictDoUpdate({
        target: subscriptions.userId,
        set: {
          tier: order.tier,
          period: order.period,
          status: 'active',
          autoRenew: 1,
          startDate: sql`CASE WHEN ${subscriptions.status} = 'active' AND ${subscriptions.endDate} > ${nowIso} THEN ${subscriptions.startDate} ELSE ${nowIso} END`,
          endDate: sql`CASE WHEN ${subscriptions.status} = 'active' AND ${subscriptions.endDate} > ${nowIso} THEN ${stackedEndDate} ELSE ${freshEndDate} END`,
          updatedAt: nowIso,
        },
      }),
    db
      .insert(users)
      .values({
        id: crypto.randomUUID(),
        clerkId: order.userId,
        tier: order.tier,
        createdAt: nowIso,
        updatedAt: nowIso,
      })
      .onConflictDoUpdate({
        target: users.clerkId,
        set: {
          tier: order.tier,
          updatedAt: nowIso,
        },
      }),
  ]);

  await notifyPostCommit(env, order);
}

async function notifyPostCommit(env: WorkerEnv, order: ActivatableOrder): Promise<void> {
  if (env.PAYMENT_SESSION_DO) {
    try {
      const stub = env.PAYMENT_SESSION_DO.get(env.PAYMENT_SESSION_DO.idFromName(order.id));
      await stub.markPaid();
    } catch (err) {
      console.warn(
        '[sepay] Best-effort DO markPaid failed:',
        err instanceof Error ? err.message : String(err),
      );
    }
  }

  if (env.EVENTS_QUEUE) {
    try {
      await env.EVENTS_QUEUE.send({
        type: 'payment.receipt',
        userId: order.userId,
        orderId: order.id,
        orderCode: order.orderCode,
        amount: order.amount,
        tier: order.tier,
        period: order.period,
      });
    } catch (err) {
      console.warn(
        '[sepay] Best-effort payment.receipt enqueue failed:',
        err instanceof Error ? err.message : String(err),
      );
    }
  }
}
