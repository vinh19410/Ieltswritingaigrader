import { env } from 'cloudflare:test';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { createD1Client, subscriptions } from '@writebuddy/db-d1';
import type { WorkerEnv } from '../src/env';
import { createApp } from '../src/index';
import type { AdminClerkClient } from '../src/types';
import {
  seedCohortGrades,
  seedExpiredUserWithSubmission,
} from './admin-seed-helpers';
import {
  ADMIN_TOKEN,
  clearAdminTables,
  makeClerkUser,
  verifyTestAdminToken,
  withAdminEnv,
} from './admin-test-helpers';

describe('Admin Users: 500 Clerk IDs json_each(?1), pure-read plans & submissions', () => {
  beforeEach(async () => {
    await clearAdminTables(env.DB);
  });

  it('filters exactly 500 Clerk user IDs via json_each(?1), picks rn=1 latest grade + total_count, and rejects >500', async () => {
    await seedCohortGrades(env.DB);
    const all500Users = Array.from({ length: 500 }, (_, i) =>
      makeClerkUser(`clerk_u_${String(i).padStart(3, '0')}`, i),
    );

    const clerkClient: AdminClerkClient = {
      getUser: async (id) => {
        const found = all500Users.find((u) => u.id === id);
        if (!found) throw Object.assign(new Error('Not found'), { status: 404 });
        return found;
      },
      getUserList: async ({ limit = 100, offset = 0, query, userId }) => {
        if (userId) {
          const set = new Set(userId);
          const matched = all500Users.filter((u) => set.has(u.id));
          return { data: matched, totalCount: matched.length };
        }
        if (query === 'too-broad') {
          const broad = Array.from({ length: 501 }, (_, i) => makeClerkUser(`broad_${i}`, i));
          return { data: broad.slice(offset, offset + limit), totalCount: 501 };
        }
        return { data: all500Users.slice(offset, offset + limit), totalCount: 500 };
      },
    };

    const app = createApp({ verifyClerkToken: verifyTestAdminToken, clerkAdminClient: clerkClient });
    const adminEnv = withAdminEnv(env as WorkerEnv);

    // Exactly 500 IDs -> runs via json_each(?1) (1 bound param), returns rn=1 latest grade + total_count
    const res = await app.fetch(
      new Request('http://localhost/admin/users?sort=lastGradedAt&q=cohort&page=1&limit=10', {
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
    expect(body.items.map((i) => i.userId)).toEqual(['clerk_u_010', 'clerk_u_499']);
    expect(body.items[0]!.overallBand).toBe(7.5);

    // 501 IDs -> 400 query too broad
    const tooBroad = await app.fetch(
      new Request('http://localhost/admin/users?sort=overallBand&q=too-broad', {
        headers: { Authorization: `Bearer ${ADMIN_TOKEN}` },
      }),
      adminEnv,
    );
    expect(tooBroad.status).toBe(400);
  });

  it('resolves expired subscription via pure-read (0 D1 writes) and serves detail + submissions with questionImageUrl', async () => {
    await seedExpiredUserWithSubmission(env.DB);
    const clerkClient: AdminClerkClient = {
      getUser: async () => {
        throw Object.assign(new Error('Not found'), { status: 404 });
      },
      getUserList: async () => ({ data: [], totalCount: 0 }),
    };

    const app = createApp({
      verifyClerkToken: verifyTestAdminToken,
      clerkAdminClient: clerkClient,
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
