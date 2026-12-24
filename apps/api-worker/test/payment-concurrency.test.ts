import { env } from 'cloudflare:test';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createD1Client, orders, subscriptions, transactions, users } from '@writebuddy/db-d1';
import type { WorkerEnv } from '../src/env';
import { createApp } from '../src/index';
import { parseSepayTransactionDateToUtc24 } from '../src/services/sepay-helpers';
import {
  clearPaymentTables,
  makeMockQueue,
  makePaymentEnv,
  makeSepayPayload,
  sepayHeaders,
} from './payment-test-helpers';
import { makeUserTestDeps, spyD1WritesAndModes } from './user-test-helpers';

const NOW_ISO = '2026-12-20T08:30:00.000Z';

function makeMockDo() {
  const markPaid = vi.fn().mockResolvedValue(undefined);
  const doBinding = {
    idFromName: vi.fn((id: string) => id),
    get: vi.fn(() => ({ markPaid })),
  } as unknown as WorkerEnv['PAYMENT_SESSION_DO'];
  return { markPaid, doBinding };
}

describe('SePay webhook concurrency races & safe timestamp fallback', () => {
  beforeEach(async () => {
    await clearPaymentTables(env.DB);
  });

  it('deduplicates concurrent replays of the same sepayId (+30d once, 1 receipt)', async () => {
    const db = createD1Client(env.DB, 'first-primary');
    await db.insert(orders).values({
      id: 'ord_same_id',
      orderCode: 'WBSAME2345',
      userId: 'user_1',
      tier: 'premium',
      period: 'monthly',
      amount: 59000,
      status: 'pending',
      expiresAt: '2026-12-20T08:45:00.000Z',
      completedAt: null,
      createdAt: '2026-12-20T08:20:00.000Z',
    });

    const { sent, queue } = makeMockQueue();
    const { markPaid, doBinding } = makeMockDo();
    const { modes, env: spiedEnv } = spyD1WritesAndModes(env);
    const pEnv = makePaymentEnv(spiedEnv, { EVENTS_QUEUE: queue, PAYMENT_SESSION_DO: doBinding });
    const app = createApp(makeUserTestDeps({ now: () => new Date(NOW_ISO) }));

    const body = JSON.stringify(
      makeSepayPayload({ id: 9501, content: 'WBSAME2345', transferAmount: 59000 }),
    );
    const responses = await Promise.all([
      app.request('/payment/webhook/sepay', { method: 'POST', headers: sepayHeaders(), body }, pEnv),
      app.request('/payment/webhook/sepay', { method: 'POST', headers: sepayHeaders(), body }, pEnv),
      app.request('/payment/webhook/sepay', { method: 'POST', headers: sepayHeaders(), body }, pEnv),
    ]);

    for (const r of responses) expect(r.status).toBe(200);

    const [sub] = await db.select().from(subscriptions).where(eq(subscriptions.userId, 'user_1'));
    const [usr] = await db.select().from(users).where(eq(users.authUserId, 'user_1'));
    const [txn] = await db.select().from(transactions).where(eq(transactions.sepayId, '9501'));
    const [ord] = await db.select().from(orders).where(eq(orders.id, 'ord_same_id'));

    expect(sub?.endDate).toBe('2027-01-19T08:30:00.000Z');
    expect(usr?.tier).toBe('premium');
    expect(txn?.status).toBe('activated');
    expect(ord?.status).toBe('completed');
    expect(sent.filter((m) => m.type === 'payment.receipt')).toHaveLength(1);
    expect(sent.filter((m) => m.type === 'ops.alert')).toHaveLength(0);
    expect(markPaid).toHaveBeenCalledTimes(1);
    expect(modes.every((m) => m === 'first-primary')).toBe(true);
  });

  it('activates only 1 of 2 concurrent distinct sepayIds for the same orderCode, marking the loser manual_review', async () => {
    const db = createD1Client(env.DB, 'first-primary');
    await db.insert(orders).values({
      id: 'ord_race_code',
      orderCode: 'WBRACE2345',
      userId: 'user_1',
      tier: 'premium',
      period: 'monthly',
      amount: 59000,
      status: 'cancelled',
      expiresAt: '2026-12-20T08:45:00.000Z',
      completedAt: null,
      createdAt: '2026-12-20T08:20:00.000Z',
    });

    const { sent, queue } = makeMockQueue();
    const { markPaid, doBinding } = makeMockDo();
    const pEnv = makePaymentEnv(env, { EVENTS_QUEUE: queue, PAYMENT_SESSION_DO: doBinding });
    const app = createApp(makeUserTestDeps({ now: () => new Date(NOW_ISO) }));

    const p1 = JSON.stringify(
      makeSepayPayload({ id: 9601, content: 'WBRACE2345', transferAmount: 59000 }),
    );
    const p2 = JSON.stringify(
      makeSepayPayload({ id: 9602, content: 'WBRACE2345', transferAmount: 59000 }),
    );
    const [r1, r2] = await Promise.all([
      app.request('/payment/webhook/sepay', { method: 'POST', headers: sepayHeaders(), body: p1 }, pEnv),
      app.request('/payment/webhook/sepay', { method: 'POST', headers: sepayHeaders(), body: p2 }, pEnv),
    ]);

    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);

    const txns = await db.select().from(transactions);
    const statuses = txns.map((t) => t.status).sort();
    expect(statuses).toEqual(['activated', 'manual_review']);
    const manualTxn = txns.find((t) => t.status === 'manual_review');
    expect(manualTxn).toMatchObject({
      orderId: 'ord_race_code',
      userId: 'user_1',
      orderCode: 'WBRACE2345',
    });

    const [sub] = await db.select().from(subscriptions).where(eq(subscriptions.userId, 'user_1'));
    expect(sub?.endDate).toBe('2027-01-19T08:30:00.000Z');
    expect(sent.filter((m) => m.type === 'payment.receipt')).toHaveLength(1);
    expect(sent.filter((m) => m.type === 'ops.alert' && m.level === 'error')).toHaveLength(1);
    expect(sent.filter((m) => m.type === 'ops.alert' && m.level === 'warning')).toHaveLength(1);
    expect(markPaid).toHaveBeenCalledTimes(1);
  });

  it('stacks +60d atomically with zero lost-update for 2 concurrent valid orders of the same user', async () => {
    const db = createD1Client(env.DB, 'first-primary');
    await db.insert(orders).values([
      {
        id: 'ord_stack_a',
        orderCode: 'WBSTKA2345',
        userId: 'user_1',
        tier: 'premium',
        period: 'monthly',
        amount: 59000,
        status: 'pending',
        expiresAt: '2026-12-20T08:45:00.000Z',
        completedAt: null,
        createdAt: '2026-12-20T08:20:00.000Z',
      },
      {
        id: 'ord_stack_b',
        orderCode: 'WBSTKB2345',
        userId: 'user_1',
        tier: 'premium',
        period: 'monthly',
        amount: 59000,
        status: 'pending',
        expiresAt: '2026-12-20T08:45:00.000Z',
        completedAt: null,
        createdAt: '2026-12-20T08:21:00.000Z',
      },
    ]);

    const { sent, queue } = makeMockQueue();
    const pEnv = makePaymentEnv(env, { EVENTS_QUEUE: queue });
    const app = createApp(makeUserTestDeps({ now: () => new Date(NOW_ISO) }));

    const [r1, r2] = await Promise.all([
      app.request(
        '/payment/webhook/sepay',
        { method: 'POST', headers: sepayHeaders(), body: JSON.stringify(makeSepayPayload({ id: 9701, content: 'WBSTKA2345', transferAmount: 59000 })) },
        pEnv,
      ),
      app.request(
        '/payment/webhook/sepay',
        { method: 'POST', headers: sepayHeaders(), body: JSON.stringify(makeSepayPayload({ id: 9702, content: 'WBSTKB2345', transferAmount: 59000 })) },
        pEnv,
      ),
    ]);

    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);

    const [sub] = await db.select().from(subscriptions).where(eq(subscriptions.userId, 'user_1'));
    expect(sub?.endDate).toBe('2027-02-18T08:30:00.000Z');
    expect(sent.filter((m) => m.type === 'payment.receipt')).toHaveLength(2);
  });

  it('falls back safely to fallbackNow when SePay transactionDate year is out of 4-digit UTC range', () => {
    const fallback = new Date(NOW_ISO);
    expect(parseSepayTransactionDateToUtc24('+010000-01-01T00:00:00.000Z', fallback)).toBe(NOW_ISO);
    expect(parseSepayTransactionDateToUtc24('0000-01-01 00:00:00', fallback)).toBe(NOW_ISO);
    expect(parseSepayTransactionDateToUtc24('2026-12-20 15:30:00', fallback)).toBe(NOW_ISO);
  });
});
