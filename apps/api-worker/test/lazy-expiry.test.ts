import { env } from 'cloudflare:test';
import { eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  createD1Client,
  subscriptions,
  throttleConfig,
  userDailyQuotas,
  users,
} from '@writebuddy/db-d1';
import { createApp } from '../src/index';
import { createClerkAuthMiddleware } from '../src/middleware/clerk-auth';
import { d1ModeMiddleware } from '../src/middleware/d1-mode';
import { errorHandler } from '../src/middleware/error-handler';
import {
  requireActiveSubscriptionHook,
  resolveEffectiveSubscription,
} from '../src/services/lazy-subscription';
import type { AppEnv } from '../src/types';
import { FIXED_NOW } from './fixtures';
import {
  authHeaders,
  clearUserTables,
  makeUserTestDeps,
  spyD1WritesAndModes,
} from './user-test-helpers';

describe('Lazy subscription expiry (Ruling #3: pure read, 0 D1 writes on GET)', () => {
  beforeEach(async () => {
    await clearUserTables(env.DB);
  });

  it('treats expired active subscription as free/expired with ZERO D1 writes on GET /quota', async () => {
    const seedDb = createD1Client(env.DB, 'first-primary');
    await seedDb.insert(subscriptions).values({
      id: 'sub_exp',
      userId: 'user_1',
      tier: 'premium',
      period: 'monthly',
      status: 'active',
      startDate: '2026-11-01T00:00:00.000Z',
      endDate: '2026-12-19T23:59:59.000Z',
      autoRenew: 1,
      updatedAt: '2026-11-01T00:00:00.000Z',
    });
    await seedDb.insert(userDailyQuotas).values({
      userId: 'user_1',
      date: '2026-12-20',
      count: 1,
      createdAt: FIXED_NOW,
    });

    const { modes, writeSqls, env: spiedEnv } = spyD1WritesAndModes(env);
    const spiedDb = createD1Client(spiedEnv.DB, 'first-primary');
    const resolved = await resolveEffectiveSubscription(spiedDb, 'user_1', new Date(FIXED_NOW));
    expect(resolved).toEqual({
      tier: 'free',
      status: 'expired',
      isPro: false,
      endDate: '2026-12-19T23:59:59.000Z',
      autoRenew: true,
      period: 'monthly',
      source: 'subscription',
    });

    const app = createApp(makeUserTestDeps());
    const res = await app.request('/quota', { headers: authHeaders('tok-u1') }, spiedEnv);
    expect(res.status).toBe(200);
    expect(res.headers.get('x-d1-bookmark')).toBeNull();
    expect(await res.json()).toEqual({
      remaining: 2,
      total: 3,
      resetAt: '2026-12-21T00:00:00.000Z',
    });

    expect(writeSqls).toEqual([]);
    expect(modes.every((m) => m === 'first-primary')).toBe(true);

    // Underlying DB row was NOT mutated by GET
    const persisted = await seedDb
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.id, 'sub_exp'));
    expect(persisted[0]?.status).toBe('active');
    expect(persisted[0]?.updatedAt).toBe('2026-11-01T00:00:00.000Z');
  });

  it('keeps Pro for cancelled subscription still within term and reads throttle_config.daily_soft_cap', async () => {
    const seedDb = createD1Client(env.DB, 'first-primary');
    await seedDb.insert(throttleConfig).values({
      plan: 'premium',
      dailySoftCap: 25,
      enabled: 1,
      updatedAt: FIXED_NOW,
    });
    await seedDb.insert(subscriptions).values({
      id: 'sub_canc',
      userId: 'user_1',
      tier: 'premium',
      period: 'yearly',
      status: 'cancelled',
      startDate: '2026-01-01T00:00:00.000Z',
      endDate: '2026-12-31T00:00:00.000Z',
      autoRenew: 0,
      updatedAt: FIXED_NOW,
    });
    await seedDb.insert(userDailyQuotas).values({
      userId: 'user_1',
      date: '2026-12-20',
      count: 4,
      createdAt: FIXED_NOW,
    });

    const { writeSqls, env: spiedEnv } = spyD1WritesAndModes(env);
    const app = createApp(makeUserTestDeps());
    const res = await app.request('/quota', { headers: authHeaders('tok-u1') }, spiedEnv);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      remaining: 21,
      total: 25,
      resetAt: '2026-12-21T00:00:00.000Z',
    });
    expect(writeSqls).toEqual([]);
  });

  it('falls back to users.tier when no subscription row exists and supports requireActiveSubscriptionHook', async () => {
    const seedDb = createD1Client(env.DB, 'first-primary');
    await seedDb.insert(users).values({
      id: 'u_row_2',
      authUserId: 'user_2',
      tier: 'student',
      createdAt: FIXED_NOW,
      updatedAt: FIXED_NOW,
    });

    const deps = makeUserTestDeps();
    const app = createApp(deps);

    const proRes = await app.request('/quota', { headers: authHeaders('tok-u2') }, env);
    expect(proRes.status).toBe(200);
    expect(await proRes.json()).toEqual({
      remaining: 20,
      total: 20,
      resetAt: '2026-12-21T00:00:00.000Z',
    });

    const freeRes = await app.request('/quota', { headers: authHeaders('tok-u3') }, env);
    expect(freeRes.status).toBe(200);
    expect(await freeRes.json()).toEqual({
      remaining: 3,
      total: 3,
      resetAt: '2026-12-21T00:00:00.000Z',
    });

    const gated = new Hono<AppEnv>();
    gated.use('*', d1ModeMiddleware);
    gated.get(
      '/pro-only',
      createClerkAuthMiddleware(deps),
      requireActiveSubscriptionHook(deps),
      (c) => c.json({ ok: true }),
    );
    gated.onError(errorHandler);

    expect((await gated.request('/pro-only', { headers: authHeaders('tok-u2') }, env)).status).toBe(200);
    expect((await gated.request('/pro-only', { headers: authHeaders('tok-u3') }, env)).status).toBe(403);
  });
});
