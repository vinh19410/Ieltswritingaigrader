import { env } from 'cloudflare:test';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { createD1Client, subscriptions, users } from '@writebuddy/db-d1';
import type { WorkerEnv } from '../src/env';
import { createApp } from '../src/index';
import { clearPaymentTables } from './payment-test-helpers';
import { authHeaders, makeUserTestDeps, spyD1WritesAndModes } from './user-test-helpers';

const NOW_ISO = '2026-12-20T08:30:00.000Z';

function wrapEnvWithBeforeBatchHook(baseEnv: WorkerEnv, onBeforeBatch: () => Promise<void>) {
  let triggered = false;
  const wrapTarget = <T extends object>(target: T): T =>
    new Proxy(target, {
      get(obj, prop, receiver) {
        if (prop === 'withSession') {
          return (mode?: string) => {
            const fn = Reflect.get(obj, prop, receiver) as ((m?: string) => object) | undefined;
            return fn ? wrapTarget(fn.call(obj, mode)) : wrapTarget(obj);
          };
        }
        if (prop === 'batch') {
          return async (statements: D1PreparedStatement[]) => {
            if (!triggered) {
              triggered = true;
              await onBeforeBatch();
            }
            const fn = Reflect.get(obj, prop, receiver) as (
              stmts: D1PreparedStatement[],
            ) => Promise<D1Result[]>;
            return fn.call(obj, statements);
          };
        }
        const value = Reflect.get(obj, prop, receiver);
        return typeof value === 'function' ? value.bind(obj) : value;
      },
    });
  return { ...baseEnv, DB: wrapTarget(baseEnv.DB) } as WorkerEnv;
}

describe('/subscription GET, POST /cancel, and PATCH race guard', () => {
  beforeEach(async () => {
    await clearPaymentTables(env.DB);
  });

  it('keeps Pro entitlement on GET /subscription for unexpired cancelled subscription with 0 D1 writes', async () => {
    const db = createD1Client(env.DB, 'first-primary');
    await db.insert(subscriptions).values({
      id: 'sub_canc_valid',
      userId: 'user_1',
      tier: 'premium',
      period: 'yearly',
      status: 'cancelled',
      startDate: '2026-01-01T00:00:00.000Z',
      endDate: '2027-01-01T00:00:00.000Z',
      autoRenew: 0,
      updatedAt: '2026-06-01T00:00:00.000Z',
    });

    const { modes, writeSqls, env: spiedEnv } = spyD1WritesAndModes(env);
    const app = createApp(makeUserTestDeps({ now: () => new Date(NOW_ISO) }));
    const res = await app.request('/subscription', { headers: authHeaders() }, spiedEnv);

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      tier: 'premium',
      period: 'yearly',
      startDate: '2026-01-01T00:00:00.000Z',
      endDate: '2027-01-01T00:00:00.000Z',
      autoRenew: false,
      status: 'cancelled',
    });
    expect(writeSqls).toEqual([]);
    expect(modes.every((m) => m === 'first-primary')).toBe(true);
  });

  it('POST /subscription/cancel cancels active unexpired sub and does NOT overwrite expired sub', async () => {
    const db = createD1Client(env.DB, 'first-primary');
    await db.insert(subscriptions).values([
      {
        id: 'sub_active',
        userId: 'user_1',
        tier: 'premium',
        period: 'monthly',
        status: 'active',
        startDate: '2026-12-01T00:00:00.000Z',
        endDate: '2026-12-31T00:00:00.000Z',
        autoRenew: 1,
        updatedAt: '2026-12-01T00:00:00.000Z',
      },
      {
        id: 'sub_expired',
        userId: 'user_2',
        tier: 'premium',
        period: 'monthly',
        status: 'active',
        startDate: '2026-11-01T00:00:00.000Z',
        endDate: '2026-12-19T00:00:00.000Z',
        autoRenew: 1,
        updatedAt: '2026-11-01T00:00:00.000Z',
      },
    ]);

    const app = createApp(makeUserTestDeps({ now: () => new Date(NOW_ISO) }));

    const rActive = await app.request(
      '/subscription/cancel',
      { method: 'POST', headers: authHeaders('tok-u1') },
      env,
    );
    expect(rActive.status).toBe(200);
    const [u1Sub] = await db.select().from(subscriptions).where(eq(subscriptions.userId, 'user_1'));
    expect(u1Sub?.status).toBe('cancelled');
    expect(u1Sub?.autoRenew).toBe(0);

    const rExpired = await app.request(
      '/subscription/cancel',
      { method: 'POST', headers: authHeaders('tok-u2') },
      env,
    );
    expect(rExpired.status).toBe(200);
    const [u2Sub] = await db.select().from(subscriptions).where(eq(subscriptions.userId, 'user_2'));
    expect(u2Sub?.status).toBe('active');
    expect(u2Sub?.autoRenew).toBe(1);
  });

  it('PATCH /subscription race guard refuses to downgrade users.tier when a concurrent activation commits before batch()', async () => {
    const rawDb = createD1Client(env.DB, 'first-primary');
    await rawDb.insert(users).values({
      id: 'usr_race_1',
      authUserId: 'user_1',
      tier: 'premium',
      createdAt: '2026-11-01T00:00:00.000Z',
      updatedAt: '2026-11-01T00:00:00.000Z',
    });
    await rawDb.insert(subscriptions).values({
      id: 'sub_race_1',
      userId: 'user_1',
      tier: 'premium',
      period: 'monthly',
      status: 'active',
      startDate: '2026-11-01T00:00:00.000Z',
      endDate: '2026-12-19T00:00:00.000Z',
      autoRenew: 1,
      updatedAt: '2026-11-01T00:00:00.000Z',
    });

    const raceEnv = wrapEnvWithBeforeBatchHook(env, async () => {
      // Simulate SePay activation winning right between expired-sub SELECT and downgrade db.batch()
      await rawDb
        .update(subscriptions)
        .set({
          status: 'active',
          endDate: '2027-01-19T08:30:00.000Z',
          autoRenew: 1,
          updatedAt: NOW_ISO,
        })
        .where(eq(subscriptions.userId, 'user_1'));
      await rawDb
        .update(users)
        .set({ tier: 'premium', updatedAt: NOW_ISO })
        .where(eq(users.authUserId, 'user_1'));
    });

    const app = createApp(makeUserTestDeps({ now: () => new Date(NOW_ISO) }));
    const res = await app.request(
      '/subscription',
      { method: 'PATCH', headers: authHeaders('tok-u1'), body: JSON.stringify({ autoRenew: false }) },
      raceEnv,
    );
    expect(res.status).toBe(200);

    const [usr] = await rawDb.select().from(users).where(eq(users.authUserId, 'user_1'));
    const [sub] = await rawDb.select().from(subscriptions).where(eq(subscriptions.userId, 'user_1'));
    expect(usr?.tier).toBe('premium');
    expect(sub?.status).toBe('active');
    expect(sub?.endDate).toBe('2027-01-19T08:30:00.000Z');
  });
});
