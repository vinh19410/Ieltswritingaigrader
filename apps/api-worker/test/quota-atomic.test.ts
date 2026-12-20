import { env } from 'cloudflare:test';
import { and, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { createD1Client, userDailyQuotas } from '@writebuddy/db-d1';
import {
  buildRateLimitHeaders,
  releaseSlots,
  reserveSlots,
} from '../src/services/quota-atomic';
import { FIXED_NOW } from './fixtures';
import { clearUserTables } from './user-test-helpers';

describe('Atomic D1 Quota (reserveSlots, releaseSlots, buildRateLimitHeaders)', () => {
  beforeEach(async () => {
    await clearUserTables(env.DB);
  });

  it('allows exactly 2 out of 10 concurrent reserveSlots when cap = 2 and persists count === 2', async () => {
    const db = createD1Client(env.DB, 'first-primary');
    const now = new Date(FIXED_NOW);

    const results = await Promise.all(
      Array.from({ length: 10 }, () => reserveSlots(db, 'user_1', 1, 2, now)),
    );

    const allowed = results.filter((r) => r.allowed);
    const rejected = results.filter((r) => !r.allowed);
    expect(allowed).toHaveLength(2);
    expect(rejected).toHaveLength(8);
    expect(allowed.map((r) => r.remaining).sort((a, b) => a - b)).toEqual([0, 1]);
    expect(rejected.every((r) => r.remaining === 0 && r.total === 2)).toBe(true);
    expect(results.every((r) => r.dateKey === '2026-12-20' && r.resetAt === '2026-12-21T00:00:00.000Z')).toBe(true);

    const rows = await db
      .select()
      .from(userDailyQuotas)
      .where(and(eq(userDailyQuotas.userId, 'user_1'), eq(userDailyQuotas.date, '2026-12-20')));
    expect(rows).toHaveLength(1);
    expect(rows[0]?.count).toBe(2);
  });

  it('rejects invalid slotCount guards without inserting rows and supports multi-slot reserve', async () => {
    const db = createD1Client(env.DB, 'first-primary');
    const now = new Date(FIXED_NOW);

    const zeroRes = await reserveSlots(db, 'user_2', 0, 3, now);
    const overCapRes = await reserveSlots(db, 'user_2', 4, 3, now);
    expect(zeroRes.allowed).toBe(false);
    expect(overCapRes.allowed).toBe(false);

    const rowsAfterGuard = await db.select().from(userDailyQuotas);
    expect(rowsAfterGuard).toHaveLength(0);

    const twoSlots = await reserveSlots(db, 'user_2', 2, 3, now);
    expect(twoSlots).toMatchObject({ allowed: true, remaining: 1, total: 3 });

    const overflowSlots = await reserveSlots(db, 'user_2', 2, 3, now);
    expect(overflowSlots).toMatchObject({ allowed: false, remaining: 0, total: 3 });
  });

  it('decrements quota via releaseSlots floored at 0 and builds all 3 X-RateLimit headers', async () => {
    const db = createD1Client(env.DB, 'first-primary');
    const now = new Date(FIXED_NOW);

    await reserveSlots(db, 'user_1', 2, 5, now);
    await releaseSlots(db, 'user_1', '2026-12-20', 1);

    let rows = await db
      .select()
      .from(userDailyQuotas)
      .where(and(eq(userDailyQuotas.userId, 'user_1'), eq(userDailyQuotas.date, '2026-12-20')));
    expect(rows[0]?.count).toBe(1);

    await releaseSlots(db, 'user_1', '2026-12-20', 5);
    rows = await db
      .select()
      .from(userDailyQuotas)
      .where(and(eq(userDailyQuotas.userId, 'user_1'), eq(userDailyQuotas.date, '2026-12-20')));
    expect(rows[0]?.count).toBe(0);

    expect(buildRateLimitHeaders(3, 2, '2026-12-21T00:00:00.000Z')).toEqual({
      'X-RateLimit-Limit': '3',
      'X-RateLimit-Remaining': '2',
      'X-RateLimit-Reset': '2026-12-21T00:00:00.000Z',
    });
  });
});
