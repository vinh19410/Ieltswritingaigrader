import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { authUsers, createD1Client } from '@writebuddy/db-d1';
import type { LeaderboardResponse } from '@writebuddy/contracts';
import { createApp } from '../src/index';
import { queryCurrentUserRank, queryLeaderboardPage } from '../src/services/leaderboard-sql';
import { clearLeaderboardState, seedGrade } from './test-helpers';

const FIXED_NOW = new Date('2026-12-20T12:00:00.000Z');
const RECENT_T1 = '2026-12-18T10:00:00.000Z';
const RECENT_T2 = '2026-12-19T10:00:00.000Z';
const MONTH_ONLY = '2026-11-28T10:00:00.000Z';
const OLD_TIME = '2026-09-01T10:00:00.000Z';

describe('Leaderboard SQL & LEADERBOARD_KV on workerd', () => {
  beforeEach(async () => {
    await clearLeaderboardState(env);
  });

  it('computes most_improved [5.0, 6.5, 7.5] with identical timestamps as 2.5 (no CURRENT ROW 0.0 bug)', async () => {
    await seedGrade(env.DB, 'a1', 'u_same_ts', 'task2', 5.0, RECENT_T1);
    await seedGrade(env.DB, 'a2', 'u_same_ts', 'task2', 6.5, RECENT_T1);
    await seedGrade(env.DB, 'a3', 'u_same_ts', 'task2', 7.5, RECENT_T1);
    await seedGrade(env.DB, 'b1', 'u_regress', 'task2', 7.0, RECENT_T1);
    await seedGrade(env.DB, 'b2', 'u_regress', 'task2', 6.0, RECENT_T2);
    await seedGrade(env.DB, 'c1', 'u_single', 'task2', 8.0, RECENT_T1);

    const db = createD1Client(env.DB, 'first-primary');
    await db.insert(authUsers).values({
      id: 'u_same_ts',
      name: 'Minh Anh',
      email: 'minh.anh@example.com',
      image: 'https://img.example.com/ma.png',
      createdAt: RECENT_T1,
      updatedAt: RECENT_T2,
    });

    const app = createApp({ now: () => FIXED_NOW });
    const res = await app.request(
      '/leaderboard?tab=most_improved&period=weekly&task=all',
      undefined,
      env,
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as LeaderboardResponse;
    expect(body.total).toBe(1);
    expect(body.entries).toEqual([
      {
        rank: 1,
        userId: 'u_same_ts',
        displayName: 'Minh Anh',
        avatarUrl: 'https://img.example.com/ma.png',
        value: 2.5,
        totalSubmissions: 3,
      },
    ]);
  });

  it('reads the display name live from auth_users, so a rename shows up on the next query', async () => {
    for (let i = 1; i <= 3; i++) await seedGrade(env.DB, `r${i}`, 'u_rename', 'task2', 7.0, RECENT_T1);
    const db = createD1Client(env.DB, 'first-primary');
    await db.insert(authUsers).values({
      id: 'u_rename',
      name: 'Old Name',
      email: 'rename@example.com',
      createdAt: RECENT_T1,
      updatedAt: RECENT_T1,
    });
    const query = { tab: 'highest_band', period: 'weekly', task: 'all', limit: 20, skip: 0 } as const;

    const before = await queryLeaderboardPage(db, query, FIXED_NOW);
    expect(before.entries[0]).toMatchObject({ displayName: 'Old Name', avatarUrl: null });

    await db
      .update(authUsers)
      .set({ name: 'New Name', image: 'https://img.example.com/new.png' })
      .where(eq(authUsers.id, 'u_rename'));

    const after = await queryLeaderboardPage(db, query, FIXED_NOW);
    expect(after.entries[0]).toMatchObject({
      displayName: 'New Name',
      avatarUrl: 'https://img.example.com/new.png',
    });
    expect(await queryCurrentUserRank(db, query, 'u_rename', FIXED_NOW)).toMatchObject({
      rank: 1,
      displayName: 'New Name',
    });
  });

  it('keeps rank parity between entries and currentUser across tie-breakers, pagination, highest_band, and most_active', async () => {
    for (let i = 1; i <= 4; i++) await seedGrade(env.DB, `c${i}`, 'u_tie_c', 'task2', 7.5, RECENT_T1);
    for (let i = 1; i <= 3; i++) await seedGrade(env.DB, `a${i}`, 'u_tie_a', 'task2', 7.5, RECENT_T1);
    for (let i = 1; i <= 3; i++) await seedGrade(env.DB, `b${i}`, 'u_tie_b', 'task2', 7.5, RECENT_T1);
    for (let i = 1; i <= 3; i++) await seedGrade(env.DB, `low${i}`, 'u_low', 'task2', 3.5, RECENT_T1);

    const app = createApp({
      now: () => FIXED_NOW,
      verifyClerkToken: async (token) => ({ sub: token }),
    });

    const hbRes = await app.request(
      '/leaderboard?tab=highest_band&period=weekly&task=all&limit=2&skip=0',
      { headers: { authorization: 'Bearer u_tie_b' } },
      env,
    );
    expect(hbRes.status).toBe(200);
    const hbBody = (await hbRes.json()) as LeaderboardResponse;
    expect(hbBody.total).toBe(4);
    expect(hbBody.entries.map((e) => [e.rank, e.userId])).toEqual([
      [1, 'u_tie_c'],
      [2, 'u_tie_a'],
    ]);
    expect(hbBody.currentUser).toMatchObject({
      rank: 3,
      userId: 'u_tie_b',
      displayName: 'Anonymous',
      value: 7.5,
      totalSubmissions: 3,
    });

    const hbPage2 = (await (
      await app.request(
        '/leaderboard?tab=highest_band&period=weekly&task=all&limit=2&skip=2',
        { headers: { authorization: 'Bearer u_tie_b' } },
        env,
      )
    ).json()) as LeaderboardResponse;
    expect(hbPage2.entries[0]?.rank).toBe(hbPage2.currentUser?.rank);
    expect(hbPage2.entries[0]?.userId).toBe('u_tie_b');

    const maBody = (await (
      await app.request('/leaderboard?tab=most_active&period=weekly&task=all', undefined, env)
    ).json()) as LeaderboardResponse;
    expect(maBody.total).toBe(3);
    expect(maBody.entries.map((e) => [e.userId, e.value])).toEqual([
      ['u_tie_c', 4],
      ['u_tie_a', 3],
      ['u_tie_b', 3],
    ]);
  });

  it('filters by period & task and serves cached public entries from LEADERBOARD_KV', async () => {
    for (let i = 1; i <= 3; i++) await seedGrade(env.DB, `w${i}`, 'u_week_t1', 'task1', 7.0, RECENT_T1);
    for (let i = 1; i <= 3; i++) await seedGrade(env.DB, `m${i}`, 'u_month_t2', 'task2', 8.0, MONTH_ONLY);
    for (let i = 1; i <= 3; i++) await seedGrade(env.DB, `o${i}`, 'u_old_t2', 'task2', 8.5, OLD_TIME);

    const app = createApp({
      now: () => FIXED_NOW,
      verifyClerkToken: async (token) => ({ sub: token }),
    });

    const weeklyT1 = (await (
      await app.request('/leaderboard?tab=highest_band&period=weekly&task=task1', undefined, env)
    ).json()) as LeaderboardResponse;
    expect(weeklyT1.entries.map((e) => e.userId)).toEqual(['u_week_t1']);

    const monthlyAll = (await (
      await app.request('/leaderboard?tab=highest_band&period=monthly&task=all', undefined, env)
    ).json()) as LeaderboardResponse;
    expect(monthlyAll.entries.map((e) => e.userId)).toEqual(['u_month_t2', 'u_week_t1']);

    const allTimeT2 = (await (
      await app.request('/leaderboard?tab=highest_band&period=all_time&task=task2', undefined, env)
    ).json()) as LeaderboardResponse;
    expect(allTimeT2.entries.map((e) => e.userId)).toEqual(['u_old_t2', 'u_month_t2']);

    expect(await env.LEADERBOARD_KV.get('lb:highest_band:weekly:task1:0:20')).not.toBeNull();

    for (let i = 1; i <= 3; i++) await seedGrade(env.DB, `n${i}`, 'u_new_t1', 'task1', 9.0, RECENT_T2);
    const cachedRes = (await (
      await app.request(
        '/leaderboard?tab=highest_band&period=weekly&task=task1',
        { headers: { authorization: 'Bearer u_new_t1' } },
        env,
      )
    ).json()) as LeaderboardResponse;

    expect(cachedRes.entries.map((e) => e.userId)).toEqual(['u_week_t1']);
    expect(cachedRes.total).toBe(1);
    expect(cachedRes.currentUser).toMatchObject({ rank: 1, userId: 'u_new_t1', value: 9 });
  });

  it('uses idx_grading_results_graded_user range scan without IS NULL OR for weekly queries', async () => {
    const plan = await env.DB.prepare(
      'EXPLAIN QUERY PLAN SELECT user_id, overall_band FROM grading_results WHERE graded_at >= ?',
    )
      .bind('2026-12-13T12:00:00.000Z')
      .all<{ detail: string }>();
    const details = plan.results.map((r) => r.detail).join(' | ');
    expect(details).toContain('SEARCH grading_results USING INDEX idx_grading_results_graded_user');
  });
});
