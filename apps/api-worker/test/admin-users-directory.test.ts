import { env } from 'cloudflare:test';
import type { AdminUserDetail, AdminUsersListResponse } from '@writebuddy/contracts';
import { beforeEach, describe, expect, it } from 'vitest';
import type { WorkerEnv } from '../src/env';
import { createApp } from '../src/index';
import { seedCohortGrades } from './admin-seed-helpers';
import {
  ADMIN_TOKEN,
  EDITOR_TOKEN,
  REGULAR_TOKEN,
  clearAdminTables,
  makeAuthUser,
  seedAuthUsers,
  verifyTestAdminToken,
  withAdminEnv,
} from './admin-test-helpers';

const app = createApp({ verifyAuthToken: verifyTestAdminToken });

function get(path: string, token = ADMIN_TOKEN, extra: Partial<WorkerEnv> = {}) {
  return app.fetch(
    new Request(`http://localhost${path}`, { headers: { authorization: `Bearer ${token}` } }),
    withAdminEnv(env as WorkerEnv, extra),
  );
}

async function list(params: Record<string, string>): Promise<AdminUsersListResponse> {
  const res = await get(`/admin/users?${new URLSearchParams(params)}`);
  expect(res.status).toBe(200);
  return (await res.json()) as AdminUsersListResponse;
}

const idsOf = (body: AdminUsersListResponse) => body.items.map((item) => item.userId);

describe('Admin user directory backed by auth_users', () => {
  beforeEach(async () => {
    await clearAdminTables(env.DB);
  });

  it('pages the newest accounts first with a stable order and a total', async () => {
    const sameTime = '2026-12-10T00:00:00.000Z';
    await seedAuthUsers(env.DB, [
      { ...makeAuthUser('u_old'), createdAt: '2026-12-01T00:00:00.000Z' },
      { ...makeAuthUser('u_a'), createdAt: sameTime },
      { ...makeAuthUser('u_b'), createdAt: sameTime },
      { ...makeAuthUser('u_new'), createdAt: '2026-12-20T00:00:00.000Z' },
      { ...makeAuthUser('u_oldest'), createdAt: '2026-11-01T00:00:00.000Z' },
    ]);

    const first = await list({ page: '1', limit: '2' });
    expect(first).toMatchObject({ total: 5, totalPages: 3, universe: 'registered' });
    expect(idsOf(first)).toEqual(['u_new', 'u_b']);
    expect(idsOf(await list({ page: '2', limit: '2' }))).toEqual(['u_a', 'u_old']);
    expect(idsOf(await list({ page: '3', limit: '2' }))).toEqual(['u_oldest']);
    expect(await list({ page: '9', limit: '2' })).toMatchObject({ items: [], total: 5 });
    expect(first.items[0]).toMatchObject({
      displayName: 'First0 Last0',
      email: 'u_new@example.com',
      imageUrl: 'https://img.example.com/u_new.png',
      createdAt: '2026-12-20T00:00:00.000Z',
      plan: { tier: 'free' },
    });
  });

  it('searches emails and names, ignoring ASCII case and treating % and _ literally', async () => {
    await seedAuthUsers(env.DB, [
      { ...makeAuthUser('u_1', 1), name: 'Lan Nguyen', email: 'lan@school.vn' },
      { ...makeAuthUser('u_2', 2), name: '100% Mai', email: 'mai_tran@example.com' },
      { ...makeAuthUser('u_3', 3), name: 'Đức Trần', email: 'maixtran@example.com' },
    ]);

    expect(idsOf(await list({ q: 'NGUYEN' }))).toEqual(['u_1']);
    expect(idsOf(await list({ q: 'SCHOOL.vn' }))).toEqual(['u_1']);
    expect(idsOf(await list({ q: '%' }))).toEqual(['u_2']);
    expect(idsOf(await list({ q: 'mai_' }))).toEqual(['u_2']);
    expect(idsOf(await list({ q: 'Đức' }))).toEqual(['u_3']);
    expect(await list({ q: 'x'.repeat(200) })).toMatchObject({ items: [], total: 0, totalPages: 0 });
    expect(await list({ q: 'x'.repeat(200), sort: 'overallBand' })).toMatchObject({
      items: [],
      total: 0,
      universe: 'graded',
    });
  });

  it('shows graded users without an account as Anonymous', async () => {
    await seedCohortGrades(env.DB);
    await seedAuthUsers(env.DB, [makeAuthUser('cohort_u_010')]);

    const graded = await list({ sort: 'overallBand' });
    expect(graded).toMatchObject({ total: 3, universe: 'graded' });
    expect(graded.items.map((item) => [item.userId, item.displayName])).toEqual([
      ['u_outside', 'Anonymous'],
      ['cohort_u_499', 'Anonymous'],
      ['cohort_u_010', 'First0 Last0'],
    ]);

    const orphan = await get('/admin/users/u_outside');
    expect(orphan.status).toBe(200);
    expect((await orphan.json()) as AdminUserDetail).toMatchObject({
      displayName: 'Anonymous',
      email: null,
      overallBand: 9,
    });
    const known = await get('/admin/users/cohort_u_010');
    expect(await known.json()).toMatchObject({ email: 'cohort_u_010@example.com', overallBand: 7.5 });
    expect((await get('/admin/users/nobody')).status).toBe(404);
  });

  it('is closed to non-admins, and to everyone when the admin list is empty', async () => {
    expect((await get('/admin/users', REGULAR_TOKEN)).status).toBe(403);
    expect((await get('/admin/users', EDITOR_TOKEN)).status).toBe(403);
    expect((await get('/admin/users', 'unknown-token')).status).toBe(401);
    expect((await get('/admin/users', ADMIN_TOKEN, { ADMIN_USER_IDS: '' })).status).toBe(403);
  });
});
