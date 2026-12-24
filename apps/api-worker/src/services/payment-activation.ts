import { and, eq, ne } from 'drizzle-orm';
import { toUtcIso24, transactions, type WriteBuddyD1Db } from '@writebuddy/db-d1';
import type { WorkerEnv } from '../env';
import { enqueueOpsAlert } from './sepay-helpers';

const DAY_MS = 24 * 60 * 60 * 1000;

export interface ActivatableOrder {
  id: string;
  userId: string;
  orderCode: string;
  amount: number;
  tier: string;
  period: string;
}

export type ActivationOutcome =
  | 'activated'
  | 'already_activated'
  | 'order_already_completed';

const UPSERT_SUBSCRIPTION_SQL = `
INSERT INTO subscriptions (
  id, user_id, tier, period, status, start_date, end_date, auto_renew, updated_at
)
SELECT ?1, ?2, ?3, ?4, 'active', ?5, ?6, 1, ?5
WHERE EXISTS (SELECT 1 FROM transactions WHERE sepay_id = ?7 AND status != 'activated')
  AND EXISTS (SELECT 1 FROM orders WHERE id = ?8 AND status IN ('pending', 'expired', 'cancelled'))
ON CONFLICT(user_id) DO UPDATE SET
  tier = excluded.tier,
  period = excluded.period,
  status = 'active',
  auto_renew = 1,
  start_date = CASE
    WHEN subscriptions.status = 'active' AND subscriptions.end_date > excluded.updated_at
    THEN subscriptions.start_date
    ELSE excluded.start_date
  END,
  end_date = CASE
    WHEN subscriptions.status = 'active' AND subscriptions.end_date > excluded.updated_at
    THEN strftime('%Y-%m-%dT%H:%M:%fZ', subscriptions.end_date, ?9)
    ELSE excluded.end_date
  END,
  updated_at = excluded.updated_at`.trim();

const UPSERT_USER_SQL = `
INSERT INTO users (id, auth_user_id, tier, created_at, updated_at)
SELECT ?1, ?2, ?3, ?4, ?4
WHERE EXISTS (SELECT 1 FROM transactions WHERE sepay_id = ?5 AND status != 'activated')
  AND EXISTS (SELECT 1 FROM orders WHERE id = ?6 AND status IN ('pending', 'expired', 'cancelled'))
ON CONFLICT(auth_user_id) DO UPDATE SET
  tier = excluded.tier,
  updated_at = excluded.updated_at`.trim();

const ACTIVATE_TRANSACTION_SQL = `
UPDATE transactions
SET status = 'activated', order_id = ?1, user_id = ?2, order_code = ?3, updated_at = ?4
WHERE sepay_id = ?5
  AND status != 'activated'
  AND EXISTS (SELECT 1 FROM orders WHERE id = ?1 AND status IN ('pending', 'expired', 'cancelled'))
RETURNING id`.trim();

const COMPLETE_ORDER_SQL = `
UPDATE orders
SET status = 'completed', completed_at = ?1
WHERE id = ?2
  AND status IN ('pending', 'expired', 'cancelled')
  AND EXISTS (
    SELECT 1 FROM transactions
    WHERE sepay_id = ?3 AND status = 'activated' AND order_id = ?2
  )
RETURNING id`.trim();

type D1ClientCarrier = WriteBuddyD1Db & { $client?: D1Database };

function requireD1Client(db: WriteBuddyD1Db): D1Database {
  const client = (db as D1ClientCarrier).$client;
  if (!client || typeof client.prepare !== 'function' || typeof client.batch !== 'function') {
    throw new Error('Expected Drizzle D1 client with $client D1Database session');
  }
  return client;
}

/**
 * Executes all 4 guarded activation statements in 1 atomic D1 `batch()` without
 * any JS pre-read of `subscriptions` (eliminates double-credit & lost-update races).
 */
export async function activateOrderAtomically(
  db: WriteBuddyD1Db,
  env: WorkerEnv,
  sepayId: string,
  order: ActivatableOrder,
  now: Date,
  nowIso: string,
): Promise<ActivationOutcome> {
  const periodDays = order.period === 'yearly' ? 365 : 30;
  const freshEndDate = toUtcIso24(new Date(now.getTime() + periodDays * DAY_MS));
  const periodModifier = `+${periodDays} days`;

  const client = requireD1Client(db);
  const results = await client.batch<{ id: string }>([
    client
      .prepare(UPSERT_SUBSCRIPTION_SQL)
      .bind(
        crypto.randomUUID(),
        order.userId,
        order.tier,
        order.period,
        nowIso,
        freshEndDate,
        sepayId,
        order.id,
        periodModifier,
      ),
    client
      .prepare(UPSERT_USER_SQL)
      .bind(crypto.randomUUID(), order.userId, order.tier, nowIso, sepayId, order.id),
    client
      .prepare(ACTIVATE_TRANSACTION_SQL)
      .bind(order.id, order.userId, order.orderCode, nowIso, sepayId),
    client.prepare(COMPLETE_ORDER_SQL).bind(nowIso, order.id, sepayId),
  ]);

  const updatedOrders = results[3]?.results ?? [];
  if (updatedOrders.length > 0) {
    await notifyPostCommit(env, order);
    return 'activated';
  }

  const txnRows = await db
    .select({ status: transactions.status })
    .from(transactions)
    .where(eq(transactions.sepayId, sepayId))
    .limit(1);

  if (txnRows[0]?.status === 'activated') {
    return 'already_activated';
  }

  const updated = await db
    .update(transactions)
    .set({ status: 'manual_review', orderId: order.id, userId: order.userId, orderCode: order.orderCode, updatedAt: nowIso })
    .where(and(eq(transactions.sepayId, sepayId), ne(transactions.status, 'activated'), ne(transactions.status, 'manual_review')))
    .returning({ id: transactions.id });

  if (updated.length > 0) {
    await enqueueOpsAlert(env, {
      level: 'error',
      title: 'SePay duplicate payment on concurrently completed order',
      details: `sepayId=${sepayId} orderId=${order.id} orderCode=${order.orderCode}`,
    });
  }

  return 'order_already_completed';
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
