import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';
import { authUsers, createD1Client, essays, gradingResults, gradingRewrites } from '@writebuddy/db-d1';
import { createApp } from '../src/index';
import { FIXED_NOW } from './fixtures';
import { breakD1 } from './test-helpers';
import {
  authHeaders,
  buildGradingResultJson,
  buildReplayableRewriteFixture,
  clearUserTables,
  makeUserTestDeps,
  spyD1WritesAndModes,
} from './user-test-helpers';

describe('Shared Submissions & Comments CRUD on workerd', () => {
  beforeEach(async () => {
    await clearUserTables(env.DB);
  });

  async function seedOwnedSubmission() {
    const db = createD1Client(env.DB, 'first-primary');
    await db.insert(essays).values({
      id: 'sub_share_1',
      userId: 'user_1',
      questionId: 'q_1',
      task: 'task2',
      type: 'opinion',
      submittedAt: FIXED_NOW,
      content: 'Technology connects communities across the globe.',
      question: 'Technology connects people. Do you agree?',
      wordCount: 265,
    });
    await db.insert(gradingResults).values({
      id: 'gr_share_1',
      userId: 'user_1',
      essayId: 'sub_share_1',
      task: 'task2',
      overallBand: 6.5,
      trBand: 6.5,
      ccBand: 6.5,
      lrBand: 6.5,
      grBand: 6.5,
      errorSummaryJson: '{}',
      resultJson: buildGradingResultJson(6.5),
      gradedAt: FIXED_NOW,
    });
    await db.insert(gradingRewrites).values({
      essayId: 'sub_share_1',
      userId: 'user_1',
      ...buildReplayableRewriteFixture(),
      updatedAt: FIXED_NOW,
    });
  }

  it('toggles share state (enable, disable, rotate token on re-enable) and enforces ownership 404', async () => {
    await seedOwnedSubmission();
    const { modes, env: spiedEnv } = spyD1WritesAndModes(env);
    const app = createApp(makeUserTestDeps());

    // Non-owner cannot inspect or toggle share state
    expect((await app.request('/submissions/sub_share_1/share', { headers: authHeaders('tok-u2') }, spiedEnv)).status).toBe(404);

    const init = await app.request('/submissions/sub_share_1/share', { headers: authHeaders('tok-u1') }, spiedEnv);
    expect(init.status).toBe(200);
    expect(await init.json()).toEqual({ enabled: false });

    const enabled1 = await app.request(
      '/submissions/sub_share_1/share',
      { method: 'PUT', headers: authHeaders('tok-u1'), body: JSON.stringify({ enabled: true }) },
      spiedEnv,
    );
    expect(enabled1.status).toBe(200);
    const s1 = (await enabled1.json()) as { enabled: boolean; shareToken: string; shareUrlPath: string };
    expect(s1.enabled).toBe(true);
    expect(s1.shareUrlPath).toBe(`/shared/${s1.shareToken}`);

    // Viewer gets shared submission without leaking submissionId; canComment is true for viewer, false for owner
    const viewerView = await app.request(`/shared-submissions/${s1.shareToken}`, { headers: authHeaders('tok-u2') }, spiedEnv);
    expect(viewerView.status).toBe(200);
    const viewerBody = (await viewerView.json()) as { canComment: boolean; gradingResult: Record<string, unknown> };
    expect(viewerBody.canComment).toBe(true);
    expect('submissionId' in viewerBody.gradingResult).toBe(false);

    const ownerView = await app.request(`/shared-submissions/${s1.shareToken}`, { headers: authHeaders('tok-u1') }, spiedEnv);
    expect(((await ownerView.json()) as { canComment: boolean }).canComment).toBe(false);

    // Disable hides shared link; re-enable rotates token
    await app.request(
      '/submissions/sub_share_1/share',
      { method: 'PUT', headers: authHeaders('tok-u1'), body: JSON.stringify({ enabled: false }) },
      spiedEnv,
    );
    expect((await app.request(`/shared-submissions/${s1.shareToken}`, { headers: authHeaders('tok-u2') }, spiedEnv)).status).toBe(404);

    const enabled2 = await app.request(
      '/submissions/sub_share_1/share',
      { method: 'PUT', headers: authHeaders('tok-u1'), body: JSON.stringify({ enabled: true }) },
      spiedEnv,
    );
    const s2 = (await enabled2.json()) as { shareToken: string };
    expect(s2.shareToken).not.toBe(s1.shareToken);
    expect(modes.every((m) => m === 'first-primary')).toBe(true);
    expect(enabled2.headers.get('x-d1-bookmark')).toBeNull();
  });

  it('supports public & anonymous comments CRUD with owner/cross-user 403 and 404 guards', async () => {
    await seedOwnedSubmission();
    const app = createApp(makeUserTestDeps());

    const shareRes = await app.request(
      '/submissions/sub_share_1/share',
      { method: 'PUT', headers: authHeaders('tok-u1'), body: JSON.stringify({ enabled: true }) },
      env,
    );
    const { shareToken } = (await shareRes.json()) as { shareToken: string };

    // Owner cannot comment on own submission (403)
    const ownerComment = await app.request(
      `/shared-submissions/${shareToken}/comments`,
      { method: 'POST', headers: authHeaders('tok-u1'), body: JSON.stringify({ content: 'Self comment', identityMode: 'anonymous' }) },
      env,
    );
    expect(ownerComment.status).toBe(403);

    // Peer creates public comment using injected getUserProfile
    const pubRes = await app.request(
      `/shared-submissions/${shareToken}/comments`,
      { method: 'POST', headers: authHeaders('tok-u2'), body: JSON.stringify({ content: 'Strong thesis!', identityMode: 'public' }) },
      env,
    );
    expect(pubRes.status).toBe(201);
    const pubComment = (await pubRes.json()) as { id: string; displayName?: string; avatarUrl?: string | null; isMine: boolean };
    expect(pubComment).toMatchObject({
      displayName: 'Profile user_2',
      avatarUrl: 'https://img.example.com/user_2.png',
      isMine: true,
    });

    // Peer 3 creates anonymous comment (no displayName/avatarUrl)
    const anonRes = await app.request(
      `/shared-submissions/${shareToken}/comments`,
      { method: 'POST', headers: authHeaders('tok-u3'), body: JSON.stringify({ content: 'Check cohesion', identityMode: 'anonymous' }) },
      env,
    );
    expect(anonRes.status).toBe(201);
    const anonComment = (await anonRes.json()) as Record<string, unknown>;
    expect('displayName' in anonComment).toBe(false);

    // List comments shows isMine per viewer
    const listRes = await app.request(`/shared-submissions/${shareToken}/comments`, { headers: authHeaders('tok-u2') }, env);
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as { total: number; items: Array<{ id: string; isMine: boolean }> };
    expect(listBody.total).toBe(2);
    expect(listBody.items.find((i) => i.id === pubComment.id)?.isMine).toBe(true);

    // Cross-user edit/delete => 403; nonexistent comment => 404
    expect((await app.request(`/shared-submissions/${shareToken}/comments/${pubComment.id}`, { method: 'PATCH', headers: authHeaders('tok-u3'), body: JSON.stringify({ content: 'Hijack' }) }, env)).status).toBe(403);
    expect((await app.request(`/shared-submissions/${shareToken}/comments/${pubComment.id}`, { method: 'DELETE', headers: authHeaders('tok-u3') }, env)).status).toBe(403);
    expect((await app.request(`/shared-submissions/${shareToken}/comments/nonexistent`, { method: 'DELETE', headers: authHeaders('tok-u2') }, env)).status).toBe(404);

    // Author edits & deletes own comment (200 / 204)
    const editRes = await app.request(
      `/shared-submissions/${shareToken}/comments/${pubComment.id}`,
      { method: 'PATCH', headers: authHeaders('tok-u2'), body: JSON.stringify({ content: 'Updated thesis note' }) },
      env,
    );
    expect(editRes.status).toBe(200);
    expect(((await editRes.json()) as { content: string }).content).toBe('Updated thesis note');

    const delRes = await app.request(
      `/shared-submissions/${shareToken}/comments/${pubComment.id}`,
      { method: 'DELETE', headers: authHeaders('tok-u2') },
      env,
    );
    expect(delRes.status).toBe(204);
  });

  it('takes the public commenter identity from auth_users with safe fallbacks', async () => {
    await seedOwnedSubmission();
    const app = createApp(makeUserTestDeps({ getUserProfile: undefined }));
    const shareRes = await app.request(
      '/submissions/sub_share_1/share',
      { method: 'PUT', headers: authHeaders('tok-u1'), body: JSON.stringify({ enabled: true }) },
      env,
    );
    const { shareToken } = (await shareRes.json()) as { shareToken: string };
    const comment = async (requestEnv: typeof env) => {
      const res = await app.request(
        `/shared-submissions/${shareToken}/comments`,
        { method: 'POST', headers: authHeaders('tok-u2'), body: JSON.stringify({ content: 'Nice work', identityMode: 'public' }) },
        requestEnv,
      );
      return { status: res.status, body: (await res.json()) as Record<string, unknown> };
    };

    expect((await comment(env)).body).toMatchObject({ displayName: 'Learner', avatarUrl: null });

    const db = createD1Client(env.DB, 'first-primary');
    const createdAt = '2026-12-20T00:00:00.000Z';
    await db.insert(authUsers).values({
      id: 'user_2', name: 'Mai Tran', email: 'mai@example.com', image: 'https://img.example.com/mai.png', createdAt, updatedAt: createdAt,
    });
    expect((await comment(env)).body).toMatchObject({
      displayName: 'Mai Tran',
      avatarUrl: 'https://img.example.com/mai.png',
    });
    await db.update(authUsers).set({ image: 'http://insecure.example/x.png' });
    expect((await comment(env)).body).toMatchObject({ displayName: 'Mai Tran', avatarUrl: null });

    expect((await comment({ ...env, DB: breakD1(env.DB, /auth_users/) })).status).toBe(502);
  });
});
