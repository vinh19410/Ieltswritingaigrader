import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  aiUsageLogs,
  createD1Client,
  essays,
  feedback,
  gradingResults,
  gradingRewrites,
  telemetryWaitEvents,
  userProgressStats,
} from '@writebuddy/db-d1';
import { createApp } from '../src/index';
import { FIXED_NOW } from './fixtures';
import {
  authHeaders,
  buildGradingResultJson,
  buildReplayableRewriteFixture,
  clearUserTables,
  makeUserTestDeps,
  spyD1WritesAndModes,
} from './user-test-helpers';

describe('Phase 01b User CRUD routes on workerd', () => {
  beforeEach(async () => {
    await clearUserTables(env.DB);
  });

  it('rejects unauthenticated requests with 401 across all 8 User CRUD routes', async () => {
    const app = createApp(makeUserTestDeps());
    const checks: Array<[string, string]> = [
      ['GET', '/quota'],
      ['GET', '/user-settings'],
      ['GET', '/onboarding/status'],
      ['GET', '/submissions'],
      ['GET', '/submissions/sub_1/share'],
      ['POST', '/feedback'],
      ['GET', '/tracking/progress'],
      ['POST', '/telemetry/wait-event'],
    ];
    for (const [method, path] of checks) {
      const res = await app.request(path, { method }, env);
      expect(res.status, `${method} ${path}`).toBe(401);
      expect(res.headers.get('x-d1-bookmark')).toBeNull();
    }
  });

  it('handles user-settings defaults, emailGradingPdf=false preservation, and onboarding CRUD + entry-test', async () => {
    const completeChat = vi.fn().mockResolvedValue({
      content: JSON.stringify({ estimatedBand: 6.5, feedback: 'Clear ideas.' }),
      finishReason: 'stop',
      usage: { promptTokens: 120, completionTokens: 40, totalTokens: 160 },
    });
    const { modes, env: spiedEnv } = spyD1WritesAndModes(env);
    const app = createApp(makeUserTestDeps({ completeChat }));

    const defRes = await app.request('/user-settings', { headers: authHeaders() }, spiedEnv);
    expect(defRes.status).toBe(200);
    expect(await defRes.json()).toEqual({
      targetBand: null,
      currentBand: null,
      onboardingCompleted: false,
      emailGradingPdf: true,
    });

    const patch1 = await app.request(
      '/user-settings',
      { method: 'PATCH', headers: authHeaders(), body: JSON.stringify({ emailGradingPdf: false, targetBand: 7.5 }) },
      spiedEnv,
    );
    expect(patch1.status).toBe(200);
    expect(await patch1.json()).toMatchObject({ emailGradingPdf: false, targetBand: 7.5 });

    const patch2 = await app.request(
      '/user-settings',
      { method: 'PATCH', headers: authHeaders(), body: JSON.stringify({ currentBand: 6.0 }) },
      spiedEnv,
    );
    expect(await patch2.json()).toMatchObject({ emailGradingPdf: false, targetBand: 7.5, currentBand: 6.0 });

    const entryRes = await app.request(
      '/onboarding/entry-test',
      { method: 'POST', headers: authHeaders(), body: JSON.stringify({ content: 'Technology '.repeat(25) }) },
      spiedEnv,
    );
    expect(entryRes.status).toBe(200);
    // 6.5 > 6.0 => deduction 1.0 => 5.5
    expect(await entryRes.json()).toEqual({ estimatedBand: 5.5, feedback: 'Clear ideas.' });

    const usageRows = await createD1Client(env.DB, 'first-primary').select().from(aiUsageLogs);
    expect(usageRows).toHaveLength(1);
    expect(usageRows[0]).toMatchObject({ userId: 'user_1', type: 'entry-test', totalTokens: 160 });

    const compRes = await app.request(
      '/onboarding/complete',
      { method: 'POST', headers: authHeaders(), body: JSON.stringify({ currentBand: 5.5, targetBand: 7.0, source: 'entry-test' }) },
      spiedEnv,
    );
    expect(compRes.status).toBe(200);
    expect(await compRes.json()).toEqual({ success: true });

    const stRes = await app.request('/onboarding/status', { headers: authHeaders() }, spiedEnv);
    expect(await stRes.json()).toEqual({ completed: true, currentBand: 5.5, targetBand: 7.0 });

    const skipRes = await app.request('/onboarding/skip', { method: 'POST', headers: authHeaders('tok-u2') }, spiedEnv);
    expect(skipRes.status).toBe(200);
    expect(modes.every((m) => m === 'first-primary')).toBe(true);
  });

  it('lists submissions (batch + question filter), replays rewrite cache on detail, and enforces 404 cross-user', async () => {
    const db = createD1Client(env.DB, 'first-primary');
    const longQ = 'Q'.repeat(130);
    await db.insert(essays).values([
      { id: 'e_1', userId: 'user_1', questionId: 'q_1', task: 'task2', type: 'opinion', submittedAt: '2026-12-19T10:00:00.000Z', content: 'Essay 1', question: longQ, wordCount: 265 },
      { id: 'e_2', userId: 'user_1', questionId: 'q_2', task: 'task2', type: 'discussion', submittedAt: '2026-12-20T10:00:00.000Z', content: 'Essay 2', question: 'Short Q2', wordCount: 290 },
      { id: 'e_other', userId: 'user_2', questionId: 'q_1', task: 'task2', type: 'opinion', submittedAt: '2026-12-20T11:00:00.000Z', content: 'Other', question: 'Other Q', wordCount: 250 },
    ]);
    await db.insert(gradingResults).values({
      id: 'g_1', userId: 'user_1', essayId: 'e_1', task: 'task2',
      overallBand: 6.5, trBand: 6.5, ccBand: 6.5, lrBand: 6.5, grBand: 6.5,
      errorSummaryJson: '{}', resultJson: buildGradingResultJson(6.5), gradedAt: FIXED_NOW,
    });
    await db.insert(gradingRewrites).values({
      essayId: 'e_1', userId: 'user_1', ...buildReplayableRewriteFixture(), updatedAt: FIXED_NOW,
    });

    const app = createApp(makeUserTestDeps());
    const listRes = await app.request('/submissions?page=1&limit=10', { headers: authHeaders() }, env);
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as { items: Array<{ id: string; questionSnippet: string; overallBand: number }>; total: number };
    expect(listBody.total).toBe(2);
    expect(listBody.items.map((i) => i.id)).toEqual(['e_2', 'e_1']);
    expect(listBody.items[1]?.questionSnippet).toHaveLength(100);
    expect(listBody.items[1]?.overallBand).toBe(6.5);

    const byQ = await app.request('/submissions/question/q_1', { headers: authHeaders() }, env);
    expect(((await byQ.json()) as { total: number }).total).toBe(1);

    const detail = await app.request('/submissions/e_1', { headers: authHeaders() }, env);
    expect(detail.status).toBe(200);
    expect(await detail.json()).toMatchObject({
      id: 'e_1',
      gradingResult: { submissionId: 'e_1', upgradedOverallBand: 8, wordCount: 280 },
    });

    expect((await app.request('/submissions/e_other', { headers: authHeaders('tok-u1') }, env)).status).toBe(404);
  });

  it('handles feedback (201/400), tracking/progress (empty + populated + queue), and telemetry (204/413/400/strip userId)', async () => {
    const db = createD1Client(env.DB, 'first-primary');
    const send = vi.fn().mockResolvedValue(undefined);
    const { modes, env: spiedEnv } = spyD1WritesAndModes(env);
    const queueEnv = { ...spiedEnv, EVENTS_QUEUE: { send } as unknown as Queue<unknown> };
    const app = createApp(makeUserTestDeps());

    expect((await app.request('/feedback', { method: 'POST', headers: authHeaders(), body: JSON.stringify({ type: 'bug', message: 'short' }) }, queueEnv)).status).toBe(400);
    const fbOk = await app.request(
      '/feedback',
      { method: 'POST', headers: authHeaders(), body: JSON.stringify({ type: 'bug', message: 'Detailed feedback message here', allowContact: true, context: { path: '/results?token=secret#top' } }) },
      queueEnv,
    );
    expect(fbOk.status).toBe(201);
    const fbRows = await db.select().from(feedback);
    expect(JSON.parse(fbRows[0]?.contextJson ?? '{}')).toEqual({ path: '/results', allowContact: true });

    const emptyTrack = await app.request('/tracking/progress', { headers: authHeaders() }, queueEnv);
    expect(emptyTrack.status).toBe(200);
    expect(await emptyTrack.json()).toMatchObject({ overallBand: null, totalSubmissions: 0, targetProgress: 0 });
    expect(send).toHaveBeenCalledWith({ type: 'tracking.recompute', userId: 'user_1' });

    await db.insert(userProgressStats).values({
      userId: 'user_1', overallBand: 6.5, firstBand: 5.5, bandImprovement: 1.0,
      statsJson: JSON.stringify({ totalSubmissions: 3, totalErrors: 9, errorReduction: 25 }),
      lastUpdatedAt: FIXED_NOW,
    });
    const fullTrack = await app.request('/tracking/progress', { headers: authHeaders() }, queueEnv);
    expect(await fullTrack.json()).toMatchObject({ overallBand: 6.5, bandImprovement: 1.0, totalSubmissions: 3 });

    const telOk = await app.request(
      '/telemetry/wait-event',
      { method: 'POST', headers: authHeaders('tok-u1'), body: JSON.stringify({ kind: 'grading', elapsedMs: 1200, userId: 'spoofed_evil' }) },
      queueEnv,
    );
    expect(telOk.status).toBe(204);
    const telRows = await db.select().from(telemetryWaitEvents);
    expect(telRows[0]?.userId).toBe('user_1');
    expect(telRows[0]?.payloadJson).not.toContain('spoofed_evil');

    const tooBig = await app.request(
      '/telemetry/wait-event',
      { method: 'POST', headers: authHeaders('tok-u1'), body: JSON.stringify({ kind: 'grading', elapsedMs: 100, phase: 'x'.repeat(2100) }) },
      queueEnv,
    );
    expect(tooBig.status).toBe(413);
    expect((await app.request('/telemetry/wait-event', { method: 'POST', headers: authHeaders('tok-u1'), body: JSON.stringify({ kind: 'invalid', elapsedMs: -1 }) }, queueEnv)).status).toBe(400);
    expect(modes.every((m) => m === 'first-primary')).toBe(true);
  });
});
