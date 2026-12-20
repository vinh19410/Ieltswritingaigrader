import { env, runDurableObjectAlarm, runInDurableObject } from 'cloudflare:test';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { createD1Client, orders } from '@writebuddy/db-d1';
import { createApp } from '../src/index';
import { clearPaymentTables } from './payment-test-helpers';
import { authHeaders, makeUserTestDeps } from './user-test-helpers';

const NOW_ISO = '2026-12-20T08:30:00.000Z';

async function readFullSseStream(res: Response): Promise<string> {
  const reader = res.body!.getReader();
  const decoder = new TextDecoder();
  let output = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      output += decoder.decode(value, { stream: true });
    }
    output += decoder.decode();
  } finally {
    reader.releaseLock();
  }
  return output;
}

describe('PaymentSessionDO SSE stream, markPaid RPC & UX-only alarm() on workerd', () => {
  beforeEach(async () => {
    await clearPaymentTables(env.DB);
  });

  it('streams payment_confirmed on markPaid() and immediately emits payment_confirmed on reconnect', async () => {
    const db = createD1Client(env.DB, 'first-primary');
    const orderId = 'ord_do_paid_1';
    await db.insert(orders).values({
      id: orderId,
      orderCode: 'WBDOPD2345',
      userId: 'user_1',
      tier: 'premium',
      period: 'monthly',
      amount: 59000,
      status: 'pending',
      expiresAt: '2026-12-20T08:45:00.000Z',
      completedAt: null,
      createdAt: NOW_ISO,
    });

    const app = createApp(makeUserTestDeps({ now: () => new Date(NOW_ISO) }));
    const res = await app.request(`/payment/orders/${orderId}/stream`, { headers: authHeaders() }, env);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/event-stream');
    expect(res.headers.get('cache-control')).toBe('no-cache');

    const stub = env.PAYMENT_SESSION_DO!.get(env.PAYMENT_SESSION_DO!.idFromName(orderId));
    const readPromise = readFullSseStream(res);
    await stub.markPaid();

    const text = await readPromise;
    expect(text).toContain('data: {"event":"payment_confirmed"}\n\n');

    // Reconnecting after markPaid immediately receives payment_confirmed & closes cleanly
    const reconnect = await stub.fetch('https://payment-session.internal/stream');
    expect(await readFullSseStream(reconnect)).toBe('data: {"event":"payment_confirmed"}\n\n');

    // Cleanup alarm runs after markPaid(), wipes DO storage, and NEVER emits expired
    const alarmBefore = await runInDurableObject(stub, async (_inst, state) => ({
      paid: await state.storage.get<boolean>('paid'),
      alarm: await state.storage.getAlarm(),
    }));
    expect(alarmBefore.paid).toBe(true);
    expect(alarmBefore.alarm).not.toBeNull();

    const cleaned = await runDurableObjectAlarm(stub);
    expect(cleaned).toBe(true);

    const storageAfter = await runInDurableObject(stub, async (_inst, state) => ({
      paid: await state.storage.get<boolean>('paid'),
      keyCount: (await state.storage.list()).size,
      alarm: await state.storage.getAlarm(),
    }));
    expect(storageAfter).toEqual({ paid: undefined, keyCount: 0, alarm: null });
  });

  it('emits expired on UX-only alarm(), closes stream, clears storage, and NEVER mutates D1', async () => {
    const db = createD1Client(env.DB, 'first-primary');
    const orderId = 'ord_do_alarm_1';
    await db.insert(orders).values({
      id: orderId,
      orderCode: 'WBDOAL2345',
      userId: 'user_1',
      tier: 'premium',
      period: 'monthly',
      amount: 59000,
      status: 'pending',
      expiresAt: '2026-12-20T08:45:00.000Z',
      completedAt: null,
      createdAt: NOW_ISO,
    });

    const app = createApp(makeUserTestDeps({ now: () => new Date(NOW_ISO) }));
    const res = await app.request(`/payment/orders/${orderId}/stream`, { headers: authHeaders() }, env);
    expect(res.status).toBe(200);

    const stub = env.PAYMENT_SESSION_DO!.get(env.PAYMENT_SESSION_DO!.idFromName(orderId));
    const readPromise = readFullSseStream(res);
    const ran = await runDurableObjectAlarm(stub);
    expect(ran).toBe(true);

    const text = await readPromise;
    expect(text).toContain('data: {"event":"expired"}\n\n');

    // Ruling #3: alarm() is UX-only and NEVER touches D1 orders row
    const [persisted] = await db.select().from(orders).where(eq(orders.id, orderId));
    expect(persisted?.status).toBe('pending');
  });

  it('returns immediate SSE for non-pending orders, 404 for wrong user, and cleans up on client cancel', async () => {
    const db = createD1Client(env.DB, 'first-primary');
    await db.insert(orders).values([
      {
        id: 'ord_done_sse', orderCode: 'WBDNSSE234', userId: 'user_1', tier: 'premium', period: 'monthly',
        amount: 59000, status: 'completed', expiresAt: '2026-12-20T08:45:00.000Z', completedAt: NOW_ISO, createdAt: NOW_ISO,
      },
      {
        id: 'ord_canc_sse', orderCode: 'WBCNSSE234', userId: 'user_1', tier: 'premium', period: 'monthly',
        amount: 59000, status: 'cancelled', expiresAt: '2026-12-20T08:45:00.000Z', completedAt: null, createdAt: NOW_ISO,
      },
      {
        id: 'ord_abort_sse', orderCode: 'WBABSSE234', userId: 'user_1', tier: 'premium', period: 'monthly',
        amount: 59000, status: 'pending', expiresAt: '2026-12-20T08:45:00.000Z', completedAt: null, createdAt: NOW_ISO,
      },
    ]);

    const app = createApp(makeUserTestDeps({ now: () => new Date(NOW_ISO) }));
    const doneRes = await app.request('/payment/orders/ord_done_sse/stream', { headers: authHeaders() }, env);
    expect(await readFullSseStream(doneRes)).toBe('data: {"event":"payment_confirmed"}\n\n');

    const cancRes = await app.request('/payment/orders/ord_canc_sse/stream', { headers: authHeaders() }, env);
    expect(await readFullSseStream(cancRes)).toBe('data: {"event":"cancelled"}\n\n');

    const forbidden = await app.request('/payment/orders/ord_done_sse/stream', { headers: authHeaders('tok-u2') }, env);
    expect(forbidden.status).toBe(404);

    // Open DO stream and immediately cancel reader to verify clean timer disposal
    const abortRes = await app.request('/payment/orders/ord_abort_sse/stream', { headers: authHeaders() }, env);
    await abortRes.body!.cancel();
    const stub = env.PAYMENT_SESSION_DO!.get(env.PAYMENT_SESSION_DO!.idFromName('ord_abort_sse'));
    await runDurableObjectAlarm(stub);
  });
});
