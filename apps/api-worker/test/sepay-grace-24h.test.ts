import { env } from 'cloudflare:test';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { createD1Client, orders, subscriptions, transactions } from '@writebuddy/db-d1';
import { createApp } from '../src/index';
import {
  clearPaymentTables,
  makeMockQueue,
  makePaymentEnv,
  makeSepayPayload,
  sepayHeaders,
} from './payment-test-helpers';
import { makeUserTestDeps } from './user-test-helpers';

// Webhook arrives at 15:30 VN (08:30 UTC) for orders created at 14:50 VN (07:50 UTC, expired at 08:05 UTC).
const WEBHOOK_NOW = '2026-12-20T08:30:00.000Z';
const ORDER_CREATED_1450 = '2026-12-20T07:50:00.000Z';
const ORDER_EXPIRED_1505 = '2026-12-20T08:05:00.000Z';

describe('SePay 24h VietQR grace window & cancelled/unmatched/manual_review rules (Ruling #3)', () => {
  beforeEach(async () => {
    await clearPaymentTables(env.DB);
  });

  it('activates late VietQR transfers (14:50 -> 15:30) for both pending-past-expiry and expired orders', async () => {
    const db = createD1Client(env.DB, 'first-primary');
    const { sent, queue } = makeMockQueue();
    const pEnv = makePaymentEnv(env, { EVENTS_QUEUE: queue });
    const app = createApp(makeUserTestDeps({ now: () => new Date(WEBHOOK_NOW) }));

    await db.insert(orders).values([
      {
        id: 'ord_late_pending', orderCode: 'WBLATE2345', userId: 'user_1', tier: 'premium', period: 'monthly',
        amount: 59000, status: 'pending', expiresAt: ORDER_EXPIRED_1505, completedAt: null, createdAt: ORDER_CREATED_1450,
      },
      {
        id: 'ord_late_expired', orderCode: 'WBEXPR2345', userId: 'user_2', tier: 'premium', period: 'yearly',
        amount: 499000, status: 'expired', expiresAt: ORDER_EXPIRED_1505, completedAt: null, createdAt: ORDER_CREATED_1450,
      },
    ]);

    const res1 = await app.request(
      '/payment/webhook/sepay',
      { method: 'POST', headers: sepayHeaders(), body: JSON.stringify(makeSepayPayload({ id: 8101, content: 'WBLATE2345', transferAmount: 59000 })) },
      pEnv,
    );
    const res2 = await app.request(
      '/payment/webhook/sepay',
      { method: 'POST', headers: sepayHeaders(), body: JSON.stringify(makeSepayPayload({ id: 8102, content: 'WBEXPR2345', transferAmount: 499000 })) },
      pEnv,
    );

    expect(res1.status).toBe(200);
    expect(res2.status).toBe(200);

    expect((await db.select().from(orders).where(eq(orders.id, 'ord_late_pending')))[0]?.status).toBe('completed');
    expect((await db.select().from(orders).where(eq(orders.id, 'ord_late_expired')))[0]?.status).toBe('completed');
    expect((await db.select().from(subscriptions).where(eq(subscriptions.userId, 'user_1')))[0]?.status).toBe('active');
    expect((await db.select().from(subscriptions).where(eq(subscriptions.userId, 'user_2')))[0]?.period).toBe('yearly');
    expect(sent.filter((m) => m.type === 'payment.receipt')).toHaveLength(2);
  });

  it('activates cancelled order within 24h when user has NO competing completed order, else marks manual_review', async () => {
    const db = createD1Client(env.DB, 'first-primary');
    const { sent, queue } = makeMockQueue();
    const pEnv = makePaymentEnv(env, { EVENTS_QUEUE: queue });
    const app = createApp(makeUserTestDeps({ now: () => new Date(WEBHOOK_NOW) }));

    // Case A: cancelled order with NO competing completed order -> activates + warning alert
    await db.insert(orders).values({
      id: 'ord_canc_ok', orderCode: 'WBCNCA2345', userId: 'user_1', tier: 'premium', period: 'monthly',
      amount: 59000, status: 'cancelled', expiresAt: ORDER_EXPIRED_1505, completedAt: null, createdAt: ORDER_CREATED_1450,
    });
    const okRes = await app.request(
      '/payment/webhook/sepay',
      { method: 'POST', headers: sepayHeaders(), body: JSON.stringify(makeSepayPayload({ id: 8201, content: 'WBCNCA2345', transferAmount: 59000 })) },
      pEnv,
    );
    expect(okRes.status).toBe(200);
    expect((await db.select().from(orders).where(eq(orders.id, 'ord_canc_ok')))[0]?.status).toBe('completed');
    expect((await db.select().from(transactions).where(eq(transactions.sepayId, '8201')))[0]?.status).toBe('activated');
    expect(sent.some((m) => m.type === 'ops.alert' && m.level === 'warning')).toBe(true);

    // Case B: cancelled order when user ALREADY has a completed order in 24h -> manual_review + alert
    await db.insert(orders).values({
      id: 'ord_canc_dup', orderCode: 'WBCNCB2345', userId: 'user_1', tier: 'premium', period: 'monthly',
      amount: 59000, status: 'cancelled', expiresAt: ORDER_EXPIRED_1505, completedAt: null, createdAt: ORDER_CREATED_1450,
    });
    const dupRes = await app.request(
      '/payment/webhook/sepay',
      { method: 'POST', headers: sepayHeaders(), body: JSON.stringify(makeSepayPayload({ id: 8202, content: 'WBCNCB2345', transferAmount: 59000 })) },
      pEnv,
    );
    expect(dupRes.status).toBe(200);
    expect((await db.select().from(orders).where(eq(orders.id, 'ord_canc_dup')))[0]?.status).toBe('cancelled');
    expect((await db.select().from(transactions).where(eq(transactions.sepayId, '8202')))[0]?.status).toBe('manual_review');
    expect(sent.some((m) => m.type === 'ops.alert' && m.level === 'error')).toBe(true);
  });

  it('marks unmatched for missing code, wrong amount, or >24h old orders, and manual_review for duplicate on completed', async () => {
    const db = createD1Client(env.DB, 'first-primary');
    const { sent, queue } = makeMockQueue();
    const pEnv = makePaymentEnv(env, { EVENTS_QUEUE: queue });
    const app = createApp(makeUserTestDeps({ now: () => new Date(WEBHOOK_NOW) }));

    await db.insert(orders).values([
      {
        id: 'ord_old', orderCode: 'WBEXD23456', userId: 'user_1', tier: 'premium', period: 'monthly',
        amount: 59000, status: 'expired', expiresAt: '2026-12-19T08:15:00.000Z', completedAt: null, createdAt: '2026-12-19T08:00:00.000Z',
      },
      {
        id: 'ord_done', orderCode: 'WBDNE23456', userId: 'user_2', tier: 'premium', period: 'monthly',
        amount: 59000, status: 'completed', expiresAt: ORDER_EXPIRED_1505, completedAt: ORDER_CREATED_1450, createdAt: ORDER_CREATED_1450,
      },
      {
        id: 'ord_amt', orderCode: 'WBAMT23456', userId: 'user_3', tier: 'premium', period: 'monthly',
        amount: 59000, status: 'pending', expiresAt: ORDER_EXPIRED_1505, completedAt: null, createdAt: ORDER_CREATED_1450,
      },
    ]);

    const cases = [
      makeSepayPayload({ id: 8301, content: 'no code here', transferAmount: 59000 }),
      makeSepayPayload({ id: 8302, content: 'WBEXD23456', transferAmount: 59000 }),
      makeSepayPayload({ id: 8303, content: 'WBAMT23456', transferAmount: 50000 }),
      makeSepayPayload({ id: 8304, content: 'WBDNE23456', transferAmount: 59000 }),
    ];

    for (const body of cases) {
      const res = await app.request('/payment/webhook/sepay', { method: 'POST', headers: sepayHeaders(), body: JSON.stringify(body) }, pEnv);
      expect(res.status).toBe(200);
    }

    expect((await db.select().from(transactions).where(eq(transactions.sepayId, '8301')))[0]?.status).toBe('unmatched');
    expect((await db.select().from(transactions).where(eq(transactions.sepayId, '8302')))[0]?.status).toBe('unmatched');
    expect((await db.select().from(transactions).where(eq(transactions.sepayId, '8303')))[0]?.status).toBe('unmatched');
    expect((await db.select().from(transactions).where(eq(transactions.sepayId, '8304')))[0]?.status).toBe('manual_review');
    expect(sent.filter((m) => m.type === 'ops.alert')).toHaveLength(4);
    expect(sent.some((m) => m.type === 'ops.alert' && m.title.includes('outside_24h_grace'))).toBe(true);
    expect(sent.some((m) => m.type === 'ops.alert' && m.title.includes('amount_mismatch'))).toBe(true);
  });
});
