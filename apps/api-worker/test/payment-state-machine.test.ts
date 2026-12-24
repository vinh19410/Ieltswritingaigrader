import { env } from 'cloudflare:test';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createD1Client, orders, subscriptions, transactions, users } from '@writebuddy/db-d1';
import { createApp } from '../src/index';
import { createPaymentOrder } from '../src/services/payment-service';
import {
  clearPaymentTables,
  makeMockQueue,
  makePaymentEnv,
  makeSepayPayload,
  sepayHeaders,
} from './payment-test-helpers';
import { authHeaders, makeUserTestDeps, spyD1WritesAndModes } from './user-test-helpers';

const NOW_ISO = '2026-12-20T08:30:00.000Z';

describe('Payment orders, subscription routes & SePay atomic state machine', () => {
  beforeEach(async () => {
    await clearPaymentTables(env.DB);
  });

  it('creates/cancels orders, retries unique code collisions, and performs 0-write lazy order expiry', async () => {
    const { modes, writeSqls, env: spiedEnv } = spyD1WritesAndModes(env);
    const pEnv = makePaymentEnv(spiedEnv);
    const app = createApp(makeUserTestDeps({ now: () => new Date(NOW_ISO) }));

    const r1 = await app.request(
      '/payment/orders',
      { method: 'POST', headers: authHeaders(), body: JSON.stringify({ tier: 'premium', period: 'monthly' }) },
      pEnv,
    );
    expect(r1.status).toBe(201);
    const o1 = (await r1.json()) as { orderId: string; orderCode: string; qrUrl: string; amount: number; expiresAt: string };
    expect(o1.orderCode).toMatch(/^WB[A-HJ-NP-Z2-9]{8}$/);
    expect(o1.amount).toBe(59000);
    expect(o1.expiresAt).toBe('2026-12-20T08:45:00.000Z');
    expect(o1.qrUrl).toContain(`des=${o1.orderCode}`);
    expect(o1.qrUrl).toContain('template=compact2');

    // Second order cancels prior pending order
    const r2 = await app.request(
      '/payment/orders',
      { method: 'POST', headers: authHeaders(), body: JSON.stringify({ tier: 'premium', period: 'yearly' }) },
      pEnv,
    );
    expect(r2.status).toBe(201);
    const o2 = (await r2.json()) as { orderId: string; orderCode: string; amount: number };
    expect(o2.amount).toBe(499000);

    // Retry on unique code collision
    const db = createD1Client(env.DB, 'first-primary');
    let calls = 0;
    const retried = await createPaymentOrder(db, pEnv, 'user_2', 'premium', 'monthly', new Date(NOW_ISO), () => {
      calls += 1;
      return calls === 1 ? o2.orderCode : 'WBUNXQ2345';
    });
    expect(calls).toBe(2);
    expect(retried.orderCode).toBe('WBUNXQ2345');

    // Pure-read lazy expiry after 15m (0 D1 writes)
    writeSqls.length = 0;
    const laterApp = createApp(makeUserTestDeps({ now: () => new Date('2026-12-20T08:46:00.000Z') }));
    const getExp = await laterApp.request(`/payment/orders/${o2.orderId}`, { headers: authHeaders() }, pEnv);
    expect(getExp.status).toBe(200);
    expect(await getExp.json()).toEqual({ status: 'expired' });
    expect(writeSqls).toEqual([]);
    expect((await app.request(`/payment/orders/${o2.orderId}`, { headers: authHeaders('tok-u2') }, pEnv)).status).toBe(404);

    // Cancel pending -> 200; cancel already cancelled -> 403
    expect((await app.request(`/payment/orders/${o2.orderId}/cancel`, { method: 'POST', headers: authHeaders() }, pEnv)).status).toBe(200);
    expect((await app.request(`/payment/orders/${o2.orderId}/cancel`, { method: 'POST', headers: authHeaders() }, pEnv)).status).toBe(403);
    expect(modes.every((m) => m === 'first-primary')).toBe(true);
  });

  it('enforces fail-closed SePay auth, crash-replay atomic activation, idempotency, and +30d stacking', async () => {
    const { sent, queue } = makeMockQueue();
    const markPaid = vi.fn().mockResolvedValue(undefined);
    const mockDo = {
      idFromName: vi.fn((id: string) => id),
      get: vi.fn(() => ({ markPaid })),
    } as unknown as WorkerEnv['PAYMENT_SESSION_DO'];

    const { modes, env: spiedEnv } = spyD1WritesAndModes(env);
    const pEnv = makePaymentEnv(spiedEnv, { EVENTS_QUEUE: queue, PAYMENT_SESSION_DO: mockDo });
    const app = createApp(makeUserTestDeps({ now: () => new Date(NOW_ISO) }));

    // Auth fail-closed 401 & schema 400 & non-'in' 200
    expect((await app.request('/payment/webhook/sepay', { method: 'POST', headers: sepayHeaders('wrong'), body: JSON.stringify(makeSepayPayload()) }, pEnv)).status).toBe(401);
    expect((await app.request('/payment/webhook/sepay', { method: 'POST', headers: sepayHeaders(), body: JSON.stringify(makeSepayPayload()) }, makePaymentEnv(env, { SEPAY_WEBHOOK_KEY: '' }))).status).toBe(401);
    expect((await app.request('/payment/webhook/sepay', { method: 'POST', headers: sepayHeaders(), body: JSON.stringify({ bad: true }) }, pEnv)).status).toBe(400);
    expect((await app.request('/payment/webhook/sepay', { method: 'POST', headers: sepayHeaders(), body: JSON.stringify(makeSepayPayload({ transferType: 'out' })) }, pEnv)).status).toBe(200);

    // Create order + simulate crash after INSERT transactions(status='received')
    const db = createD1Client(env.DB, 'first-primary');
    await db.insert(orders).values({
      id: 'ord_crash', orderCode: 'WBCRSH2345', userId: 'user_1', tier: 'premium', period: 'monthly',
      amount: 59000, status: 'pending', expiresAt: '2026-12-20T08:45:00.000Z', completedAt: null, createdAt: '2026-12-20T08:20:00.000Z',
    });
    const payload = makeSepayPayload({ id: 7701, content: 'Chuyen khoan WBCRSH2345', transferAmount: 59000, transactionDate: '2026-12-20 15:30:00' });
    await db.insert(transactions).values({
      id: 'txn_precrash', sepayId: '7701', userId: null, orderId: null, orderCode: 'WBCRSH2345',
      amount: 59000, status: 'received', transactionDate: '2026-12-20T08:30:00.000Z', rawPayloadJson: JSON.stringify(payload), updatedAt: '2026-12-20T08:25:00.000Z',
    });

    // Crash-replay activates in 1 db.batch()
    const replay1 = await app.request('/payment/webhook/sepay', { method: 'POST', headers: sepayHeaders(), body: JSON.stringify(payload) }, pEnv);
    expect(replay1.status).toBe(200);
    expect(replay1.headers.get('x-d1-bookmark')).toBeNull();
    expect(markPaid).toHaveBeenCalledTimes(1);
    expect(sent).toContainEqual({ type: 'payment.receipt', userId: 'user_1', orderId: 'ord_crash', orderCode: 'WBCRSH2345', amount: 59000, tier: 'premium', period: 'monthly' });

    const [sub1] = await db.select().from(subscriptions).where(eq(subscriptions.userId, 'user_1'));
    const [txn1] = await db.select().from(transactions).where(eq(transactions.sepayId, '7701'));
    const [usr1] = await db.select().from(users).where(eq(users.authUserId, 'user_1'));
    expect(txn1?.status).toBe('activated');
    expect(txn1?.transactionDate).toBe('2026-12-20T08:30:00.000Z');
    expect(sub1?.endDate).toBe('2027-01-19T08:30:00.000Z');
    expect(usr1?.tier).toBe('premium');

    // Replay again when already activated -> 200 idempotent, NO double extension
    const replay2 = await app.request('/payment/webhook/sepay', { method: 'POST', headers: sepayHeaders(), body: JSON.stringify(payload) }, pEnv);
    expect(replay2.status).toBe(200);
    const [subAfterReplay] = await db.select().from(subscriptions).where(eq(subscriptions.userId, 'user_1'));
    expect(subAfterReplay?.endDate).toBe('2027-01-19T08:30:00.000Z');
    expect(markPaid).toHaveBeenCalledTimes(1);

    // Second order while active stacks +30d onto existing end_date
    await db.insert(orders).values({
      id: 'ord_stack', orderCode: 'WBSTCK2345', userId: 'user_1', tier: 'premium', period: 'monthly',
      amount: 59000, status: 'pending', expiresAt: '2026-12-20T08:45:00.000Z', completedAt: null, createdAt: '2026-12-20T08:25:00.000Z',
    });
    const stackRes = await app.request(
      '/payment/webhook/sepay',
      { method: 'POST', headers: sepayHeaders(), body: JSON.stringify(makeSepayPayload({ id: 7702, content: 'WBSTCK2345', transferAmount: 59000 })) },
      pEnv,
    );
    expect(stackRes.status).toBe(200);
    const [subStacked] = await db.select().from(subscriptions).where(eq(subscriptions.userId, 'user_1'));
    expect(subStacked?.endDate).toBe('2027-02-18T08:30:00.000Z');
    expect(modes.every((m) => m === 'first-primary')).toBe(true);
  });

  it('serves pure-read GET /subscription, opportunistic PATCH expiry, cancel, and activated transactions', async () => {
    const db = createD1Client(env.DB, 'first-primary');
    const { writeSqls, env: spiedEnv } = spyD1WritesAndModes(env);
    const app = createApp(makeUserTestDeps({ now: () => new Date(NOW_ISO) }));

    expect(await (await app.request('/subscription', { headers: authHeaders() }, spiedEnv)).json()).toBeNull();
    await db.insert(users).values({ id: 'u1', authUserId: 'user_1', tier: 'premium', createdAt: NOW_ISO, updatedAt: NOW_ISO });
    await db.insert(subscriptions).values({
      id: 'sub_1', userId: 'user_1', tier: 'premium', period: 'monthly', status: 'active',
      startDate: '2026-11-01T00:00:00.000Z', endDate: '2026-12-19T00:00:00.000Z', autoRenew: 1, updatedAt: '2026-11-01T00:00:00.000Z',
    });
    await db.insert(transactions).values([
      { id: 't_act', sepayId: '10', userId: 'user_1', orderId: null, orderCode: 'WBAAA23456', amount: 59000, status: 'activated', transactionDate: NOW_ISO, rawPayloadJson: JSON.stringify({ gateway: 'MBBank' }), updatedAt: NOW_ISO },
      { id: 't_unm', sepayId: '11', userId: 'user_1', orderId: null, orderCode: 'WBBBB23456', amount: 59000, status: 'unmatched', transactionDate: NOW_ISO, rawPayloadJson: JSON.stringify({ gateway: 'VCB' }), updatedAt: NOW_ISO },
    ]);

    writeSqls.length = 0;
    const getRes = await app.request('/subscription', { headers: authHeaders() }, spiedEnv);
    expect(await getRes.json()).toMatchObject({ tier: 'free', status: 'expired' });
    expect(writeSqls).toEqual([]);

    // PATCH with 0 active changes opportunistically persists expired + users.tier='free'
    expect((await app.request('/subscription', { method: 'PATCH', headers: authHeaders(), body: JSON.stringify({ autoRenew: false }) }, spiedEnv)).status).toBe(200);
    expect((await db.select().from(subscriptions).where(eq(subscriptions.userId, 'user_1')))[0]?.status).toBe('expired');
    expect((await db.select().from(users).where(eq(users.authUserId, 'user_1')))[0]?.tier).toBe('free');

    // Transactions only return activated with extracted bankGateway
    const txRes = await app.request('/subscription/transactions', { headers: authHeaders() }, spiedEnv);
    expect(await txRes.json()).toEqual([{ id: 't_act', amount: 59000, orderCode: 'WBAAA23456', transactionDate: NOW_ISO, bankGateway: 'MBBank' }]);
  });
});

type WorkerEnv = import('../src/env').WorkerEnv;
