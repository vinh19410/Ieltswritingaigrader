import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';
import type { WorkerEnv } from '../src/env';
import { createApp } from '../src/index';
import { seedFeedbackFixtures, seedUsageLogFixtures } from './admin-seed-helpers';
import {
  ADMIN_TOKEN,
  BOTH_TOKEN,
  clearAdminTables,
  EDITOR_TOKEN,
  REGULAR_TOKEN,
  verifyTestAdminToken,
  withAdminEnv,
} from './admin-test-helpers';
import { spySessionModes } from './test-helpers';

describe('Admin RBAC, feedback, usage-stats SQL & first-primary', () => {
  beforeEach(async () => {
    await clearAdminTables(env.DB);
  });

  it('enforces 401/403/200 RBAC, fail-closed empty CSV, and admin-wins on dual membership', async () => {
    const app = createApp({ verifyClerkToken: verifyTestAdminToken });
    const adminEnv = withAdminEnv(env as WorkerEnv);

    expect((await app.fetch(new Request('http://localhost/admin/me'), adminEnv)).status).toBe(401);

    const emptyEnv = { ...env, ADMIN_USER_IDS: '', CONTENT_EDITOR_USER_IDS: '' } as WorkerEnv;
    expect(
      (await app.fetch(new Request('http://localhost/admin/me', { headers: { Authorization: `Bearer ${ADMIN_TOKEN}` } }), emptyEnv)).status,
    ).toBe(403);
    expect(
      (await app.fetch(new Request('http://localhost/admin/me', { headers: { Authorization: `Bearer ${REGULAR_TOKEN}` } }), adminEnv)).status,
    ).toBe(403);

    const editorMe = await app.fetch(
      new Request('http://localhost/admin/me', { headers: { Authorization: `Bearer ${EDITOR_TOKEN}` } }),
      adminEnv,
    );
    expect(editorMe.status).toBe(200);
    expect(await editorMe.json()).toEqual({ ok: true, role: 'content-editor' });
    expect(
      (await app.fetch(new Request('http://localhost/admin/feedback', { headers: { Authorization: `Bearer ${EDITOR_TOKEN}` } }), adminEnv)).status,
    ).toBe(403);
    expect(
      (await app.fetch(new Request('http://localhost/admin/usage-stats', { headers: { Authorization: `Bearer ${EDITOR_TOKEN}` } }), adminEnv)).status,
    ).toBe(403);

    const bothMe = await app.fetch(
      new Request('http://localhost/admin/me', { headers: { Authorization: `Bearer ${BOTH_TOKEN}` } }),
      adminEnv,
    );
    expect(bothMe.status).toBe(200);
    expect(await bothMe.json()).toEqual({ ok: true, role: 'admin' });
  });

  it('lists and updates feedback status on first-primary with zero x-d1-bookmark', async () => {
    await seedFeedbackFixtures(env.DB);
    const spy = spySessionModes(withAdminEnv(env as WorkerEnv));
    const app = createApp({
      verifyClerkToken: verifyTestAdminToken,
      now: () => new Date('2026-12-20T03:00:00.000Z'),
    });

    const listRes = await app.fetch(
      new Request('http://localhost/admin/feedback?status=pending&page=1&limit=10', {
        headers: { Authorization: `Bearer ${ADMIN_TOKEN}` },
      }),
      spy.env,
    );
    expect(listRes.status).toBe(200);
    expect(listRes.headers.get('x-d1-bookmark')).toBeNull();
    const listBody = (await listRes.json()) as {
      items: Array<{ id: string; allowContact: boolean; context: { path?: string }; status: string }>;
      total: number;
    };
    expect(listBody.total).toBe(1);
    expect(listBody.items[0]).toMatchObject({
      id: 'fb_1',
      allowContact: true,
      context: { path: '/submit' },
      status: 'pending',
    });

    const patchRes = await app.fetch(
      new Request('http://localhost/admin/feedback/fb_1/status', {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${ADMIN_TOKEN}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'processed' }),
      }),
      spy.env,
    );
    expect(patchRes.status).toBe(200);
    expect(await patchRes.json()).toMatchObject({
      id: 'fb_1',
      status: 'processed',
      processedAt: '2026-12-20T03:00:00.000Z',
    });
    expect(spy.modes.every((m) => m === 'first-primary')).toBe(true);
  });

  it('computes GET /admin/usage-stats SQL parity and validates query filters', async () => {
    await seedUsageLogFixtures(env.DB);
    const app = createApp({ verifyClerkToken: verifyTestAdminToken });
    const adminEnv = withAdminEnv(env as WorkerEnv);

    expect(
      (await app.fetch(
        new Request('http://localhost/admin/usage-stats?from=not-a-date', {
          headers: { Authorization: `Bearer ${ADMIN_TOKEN}` },
        }),
        adminEnv,
      )).status,
    ).toBe(400);

    const okRes = await app.fetch(
      new Request('http://localhost/admin/usage-stats?from=2026-12-19T00:00:00.000Z', {
        headers: { Authorization: `Bearer ${ADMIN_TOKEN}` },
      }),
      adminEnv,
    );
    expect(okRes.status).toBe(200);
    const body = (await okRes.json()) as {
      stats: Array<{ date: string; model: string; callCount: number; totalTokens: number; estimatedCostUsd: number }>;
      totals: { callCount: number; totalTokens: number; estimatedCostUsd: number };
    };
    expect(body.stats).toHaveLength(2);
    expect(body.stats[0]).toMatchObject({
      date: '2026-12-20',
      model: 'gpt-6-luna',
      callCount: 2,
      totalTokens: 2_500_000,
    });
    expect(body.stats[0]!.estimatedCostUsd).toBeCloseTo(0.65, 6);
    expect(body.stats[1]).toMatchObject({
      date: '2026-12-19',
      model: 'deepseek-v4-flash',
      callCount: 1,
      totalTokens: 2_000_000,
    });
    expect(body.totals.callCount).toBe(3);
    expect(body.totals.totalTokens).toBe(4_500_000);
    expect(body.totals.estimatedCostUsd).toBeCloseTo(0.65 + 0.88, 6);
  });
});
