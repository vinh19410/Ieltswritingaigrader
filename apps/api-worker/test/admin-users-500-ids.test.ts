import { env } from 'cloudflare:test';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { createD1Client, subscriptions } from '@writebuddy/db-d1';
import type { WorkerEnv } from '../src/env';
import { createApp } from '../src/index';
import {
  seedCohortGrades,
  seedExpiredUserWithSubmission,
} from './admin-seed-helpers';
import {
  ADMIN_TOKEN,
  clearAdminTables,
  makeAuthUser,
  seedAuthUsers,
  verifyTestAdminToken,
  withAdminEnv,
} from './admin-test-helpers';

describe('Admin Users: 500 matching IDs json_each(?1), pure-read plans & submissions', () => {
  beforeEach(async () => {
    await clearAdminTables(env.DB);
  });

  it('filters exactly 500 user IDs via json_each(?1), picks rn=1 latest grade + total_count, and rejects >500', async () => {
    await seedCohortGrades(env.DB);
    const cohort = Array.from({ length: 500 }, (_, i) => ({
      ...makeAuthUser(`cohort_u_${String(i).padStart(3, '0')}`, i),
      name: 'Cohort Member',
    }));
    await seedAuthUsers(env.DB, cohort);

    const app = createApp({ verifyAuthToken: verifyTestAdminToken });
    const adminEnv = withAdminEnv(env as WorkerEnv);

    // Exactly 500 IDs -> runs via json_each(?1) (1 bound param), returns rn=1 latest grade + total_count
    const res = await app.fetch(
      new Request('http://localhost/admin/users?sort=lastGradedAt&q=cohort%20member&page=1&limit=10', {
        headers: { Authorization: `Bearer ${ADMIN_TOKEN}` },
      }),
      adminEnv,
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      items: Array<{ userId: string; overallBand: number; lastGradedAt: string }>;
      total: number;
      universe: string;
    };
    expect(body.universe).toBe('graded');
    expect(body.total).toBe(2);
    expect(body.items.map((i) => i.userId)).toEqual(['cohort_u_010', 'cohort_u_499']);
    expect(body.items[0]!.overallBand).toBe(7.5);

    // 501 IDs -> 400 query too broad
    await seedAuthUsers(env.DB, [
      { ...makeAuthUser('cohort_u_500'), name: 'Cohort Member' },
    ]);
    const tooBroad = await app.fetch(
      new Request('http://localhost/admin/users?sort=overallBand&q=cohort%20member', {
        headers: { Authorization: `Bearer ${ADMIN_TOKEN}` },
      }),
      adminEnv,
    );
    expect(tooBroad.status).toBe(400);
  });

  it('resolves expired subscription via pure-read (0 D1 writes) and serves detail + submissions with questionImageUrl', async () => {
    await seedExpiredUserWithSubmission(env.DB);

    const app = createApp({
      verifyAuthToken: verifyTestAdminToken,
      now: () => new Date('2026-12-20T00:00:00.000Z'),
    });
    const adminEnv = withAdminEnv(env as WorkerEnv);

    const detailRes = await app.fetch(
      new Request('http://localhost/admin/users/u_exp', {
        headers: { Authorization: `Bearer ${ADMIN_TOKEN}` },
      }),
      adminEnv,
    );
    expect(detailRes.status).toBe(200);
    expect(await detailRes.json()).toMatchObject({
      userId: 'u_exp',
      displayName: 'Anonymous',
      plan: { tier: 'free', status: 'expired', endDate: '2026-11-01T00:00:00.000Z' },
    });

    // Verify 0 D1 writes occurred on GET (stored row stays 'active')
    const db = createD1Client(env.DB, 'first-primary');
    const storedSub = await db.select().from(subscriptions).where(eq(subscriptions.userId, 'u_exp'));
    expect(storedSub[0]?.status).toBe('active');

    const subListRes = await app.fetch(
      new Request('http://localhost/admin/users/u_exp/submissions?page=1&limit=10', {
        headers: { Authorization: `Bearer ${ADMIN_TOKEN}` },
      }),
      adminEnv,
    );
    expect(subListRes.status).toBe(200);
    expect(((await subListRes.json()) as { items: unknown[] }).items).toHaveLength(1);

    const subDetailRes = await app.fetch(
      new Request('http://localhost/admin/users/u_exp/submissions/sub_essay_1', {
        headers: { Authorization: `Bearer ${ADMIN_TOKEN}` },
      }),
      adminEnv,
    );
    expect(subDetailRes.status).toBe(200);
    expect(await subDetailRes.json()).toMatchObject({
      id: 'sub_essay_1',
      questionImageUrl: 'https://r2.writebuddy.io.vn/writing-questions/chart.png',
    });
  });
});
