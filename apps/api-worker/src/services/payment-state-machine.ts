import { and, eq, gte, ne, or } from 'drizzle-orm';
import { orders, toUtcIso24, transactions, type WriteBuddyD1Db } from '@writebuddy/db-d1';
import type { SepayWebhookPayload } from '@writebuddy/domain/shared';
import type { WorkerEnv } from '../env';
import { activateOrderAtomically } from './payment-activation';
import {
  enqueueOpsAlert,
  extractOrderCode,
  parseSepayTransactionDateToUtc24,
} from './sepay-helpers';

const GRACE_WINDOW_MS = 24 * 60 * 60 * 1000;

interface NonActivatedDecision {
  status: 'unmatched' | 'manual_review';
  level: 'warning' | 'error';
  title: string;
  details: string;
  orderId?: string | null;
  userId?: string | null;
  orderCode?: string | null;
}

async function markAndAlert(
  db: WriteBuddyD1Db,
  env: WorkerEnv,
  sepayId: string,
  nowIso: string,
  decision: NonActivatedDecision,
): Promise<void> {
  const updated = await db
    .update(transactions)
    .set({
      status: decision.status,
      orderId: decision.orderId ?? null,
      userId: decision.userId ?? null,
      orderCode: decision.orderCode ?? null,
      updatedAt: nowIso,
    })
    .where(and(eq(transactions.sepayId, sepayId), ne(transactions.status, 'activated')))
    .returning({ id: transactions.id });

  if (updated.length > 0) {
    await enqueueOpsAlert(env, {
      level: decision.level,
      title: decision.title,
      details: decision.details,
    });
  }
}

/**
 * Binding Ruling #3 — SePay webhook atomic state machine.
 * - Never filters `expires_at > now` (24h VietQR grace window for pending|expired).
 * - Handles `cancelled` orders safely against duplicate completed orders in 24h.
 * - Delegates activation to 1 atomic `db.batch()` (4 statements).
 */
export async function processSepayWebhook(
  db: WriteBuddyD1Db,
  env: WorkerEnv,
  payload: SepayWebhookPayload,
  now: Date = new Date(),
): Promise<{ success: true }> {
  if (payload.transferType !== 'in') {
    return { success: true };
  }

  const sepayId = String(payload.id);
  const nowIso = toUtcIso24(now);
  const txnDateIso = parseSepayTransactionDateToUtc24(payload.transactionDate, now);
  const orderCode = extractOrderCode(payload.content);

  const inserted = await db
    .insert(transactions)
    .values({
      id: crypto.randomUUID(),
      sepayId,
      userId: null,
      orderId: null,
      orderCode,
      amount: payload.transferAmount,
      status: 'received',
      transactionDate: txnDateIso,
      rawPayloadJson: JSON.stringify(payload),
      updatedAt: nowIso,
    })
    .onConflictDoNothing({ target: transactions.sepayId })
    .returning({ id: transactions.id, status: transactions.status });

  if (inserted.length === 0) {
    const existingRows = await db
      .select({ id: transactions.id, status: transactions.status })
      .from(transactions)
      .where(eq(transactions.sepayId, sepayId))
      .limit(1);
    if (existingRows[0]?.status === 'activated') {
      return { success: true };
    }
  }

  if (!orderCode) {
    await markAndAlert(db, env, sepayId, nowIso, {
      status: 'unmatched',
      level: 'warning',
      title: 'SePay unmatched transfer (missing order code)',
      details: `sepayId=${sepayId} amount=${payload.transferAmount}`,
    });
    return { success: true };
  }

  // Intentionally NEVER filters `expires_at > now` (Ruling #3: 24h VietQR grace window).
  const orderRows = await db.select().from(orders).where(eq(orders.orderCode, orderCode)).limit(1);
  const order = orderRows[0];
  const graceCutoffIso = toUtcIso24(new Date(now.getTime() - GRACE_WINDOW_MS));

  if (!order || order.amount !== payload.transferAmount || order.createdAt < graceCutoffIso) {
    const reason = !order
      ? 'order_not_found'
      : order.amount !== payload.transferAmount
        ? 'amount_mismatch'
        : 'outside_24h_grace';
    await markAndAlert(db, env, sepayId, nowIso, {
      status: 'unmatched',
      level: 'warning',
      title: `SePay unmatched transfer (${reason})`,
      details: `sepayId=${sepayId} orderCode=${orderCode} amount=${payload.transferAmount}`,
      orderId: order?.id ?? null,
      userId: order?.userId ?? null,
      orderCode,
    });
    return { success: true };
  }

  if (order.status === 'completed') {
    await markAndAlert(db, env, sepayId, nowIso, {
      status: 'manual_review',
      level: 'error',
      title: 'SePay duplicate payment on completed order',
      details: `sepayId=${sepayId} orderId=${order.id} orderCode=${orderCode}`,
      orderId: order.id,
      userId: order.userId,
      orderCode,
    });
    return { success: true };
  }

  if (order.status === 'cancelled') {
    const competingCompleted = await db
      .select({ id: orders.id })
      .from(orders)
      .where(
        and(
          eq(orders.userId, order.userId),
          eq(orders.status, 'completed'),
          ne(orders.id, order.id),
          or(gte(orders.completedAt, graceCutoffIso), gte(orders.createdAt, graceCutoffIso)),
        ),
      )
      .limit(1);

    if (competingCompleted.length > 0) {
      await markAndAlert(db, env, sepayId, nowIso, {
        status: 'manual_review',
        level: 'error',
        title: 'SePay payment on cancelled order with competing completed order in 24h',
        details: `sepayId=${sepayId} orderId=${order.id} competingOrderId=${competingCompleted[0]?.id}`,
        orderId: order.id,
        userId: order.userId,
        orderCode,
      });
      return { success: true };
    }
  } else if (order.status !== 'pending' && order.status !== 'expired') {
    await markAndAlert(db, env, sepayId, nowIso, {
      status: 'manual_review',
      level: 'error',
      title: `SePay unexpected order status (${order.status})`,
      details: `sepayId=${sepayId} orderId=${order.id}`,
      orderId: order.id,
      userId: order.userId,
      orderCode,
    });
    return { success: true };
  }

  const outcome = await activateOrderAtomically(db, env, sepayId, order, now, nowIso);
  if (outcome === 'activated' && order.status === 'cancelled') {
    await enqueueOpsAlert(env, {
      level: 'warning',
      title: 'SePay activating cancelled order within 24h grace',
      details: `sepayId=${sepayId} orderId=${order.id} orderCode=${orderCode}`,
    });
  }
  return { success: true };
}
