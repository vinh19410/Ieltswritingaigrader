import { env } from 'cloudflare:test';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { GUIDE_SCHEMA_VERSION } from '@writebuddy/contracts';
import { createD1Client, subscriptions, writingQuestions } from '@writebuddy/db-d1';
import type { WorkerEnv } from '../src/env';
import { createApp } from '../src/index';
import { computeQuestionSampleSourceHash } from '../src/services/admin-learning-content-helpers';
import {
  ADMIN_UPLOAD_IMAGE_MAX_BYTES,
  isReusableWritingQuestionsKey,
} from '../src/services/admin-r2-upload';
import { COLLOCATION_PROMPT_VERSION } from '../src/services/collocation-surface';
import type { SurfaceRow } from '../src/services/learning-content-ai';
import { computeSampleSourceHash } from '../src/services/sample-essay-anchors';
import type { WritingQuestionRow } from '../src/services/writing-questions-service';
import type { AdminClerkClient } from '../src/types';
import { seedCohortGrades, seedExpiredUserWithSubmission } from './admin-seed-helpers';
import {
  ADMIN_TOKEN,
  clearAdminTables,
  EDITOR_TOKEN,
  makeClerkUser,
  makePngBytes,
  spyD1SqlQueries,
  verifyTestAdminToken,
  withAdminEnv,
} from './admin-test-helpers';

const ADMIN_AUTH = { Authorization: `Bearer ${ADMIN_TOKEN}` };
const EDITOR_AUTH = { Authorization: `Bearer ${EDITOR_TOKEN}` };
const EDITOR_JSON = { ...EDITOR_AUTH, 'Content-Type': 'application/json' };

describe('Admin Round-2 Hardening Regressions', () => {
  beforeEach(async () => {
    await clearAdminTables(env.DB);
  });

  it('rejects >10MB+64KB body with 413 via bodyLimit before formData() and rejects path-traversal existingImageUrl', async () => {
    const app = createApp({ verifyClerkToken: verifyTestAdminToken });
    const adminEnv = withAdminEnv(env as WorkerEnv);
    const overLimit = ADMIN_UPLOAD_IMAGE_MAX_BYTES + 64 * 1024 + 1;

    // Non-multipart over limit proves bodyLimit rejects 413 before c.req.formData() (which would 400)
    const headerRes = await app.fetch(
      new Request('http://localhost/admin/questions/upload-image', {
        method: 'POST',
        headers: { ...EDITOR_AUTH, 'Content-Length': String(overLimit) },
        body: 'x',
      }),
      adminEnv,
    );
    expect(headerRes.status).toBe(413);
    expect(await headerRes.json()).toMatchObject({ statusCode: 413, message: 'File phải nhỏ hơn 10MB' });

    let emitted = 0;
    const chunkedOversized = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (emitted > overLimit) return controller.close();
        const chunk = new Uint8Array(1024 * 1024);
        emitted += chunk.byteLength;
        controller.enqueue(chunk);
      },
    });
    const streamRes = await app.fetch(
      new Request('http://localhost/admin/questions/upload-image', {
        method: 'POST',
        headers: { ...EDITOR_AUTH, 'Transfer-Encoding': 'chunked' },
        body: chunkedOversized,
      }),
      adminEnv,
    );
    expect(streamRes.status).toBe(413);

    expect(isReusableWritingQuestionsKey('writing-questions/../secret.png')).toBe(false);
    expect(isReusableWritingQuestionsKey('writing-questions/..\\secret.png')).toBe(false);

    const traversalForm = new FormData();
    traversalForm.set('file', new File([makePngBytes(24)], 'chart.png', { type: 'image/png' }));
    traversalForm.set('existingImageUrl', 'https://r2.writebuddy.io.vn/writing-questions/../secret.png');
    const safeRes = await app.fetch(
      new Request('http://localhost/admin/questions/upload-image', {
        method: 'POST', headers: EDITOR_AUTH, body: traversalForm,
      }),
      adminEnv,
    );
    expect(safeRes.status).toBe(200);
    const body = (await safeRes.json()) as { imageUrl: string };
    expect(body.imageUrl).toMatch(/^https:\/\/r2\.writebuddy\.io\.vn\/writing-questions\/manual\/tmp-[0-9a-f-]{36}\.png$/);
    expect(await env.R2_BUCKET!.get('writing-questions/../secret.png')).toBeNull();
  });

  it('matches sample-essay-surface.ts absent hash when only outdated surface versions exist', () => {
    const question: WritingQuestionRow = {
      id: 'q_hash_1', contentHash: 'h1', task: 'task2', type: 'opinion', status: 'published',
      title: 'T', promptText: 'Prompt text', sourceUrl: null, sourceImageUrl: null,
      tagsJson: '[]', visualInventoryJson: null, metaJson: null,
      createdAt: '2026-12-20T00:00:00.000Z', updatedAt: '2026-12-20T00:00:00.000Z',
    };
    const oldSurfaces: SurfaceRow[] = [
      {
        questionId: 'q_hash_1', surfaceType: 'writing_guide', version: 'legacy-guide-v0',
        sourceHash: 'old', generatedAt: '2026-12-19T00:00:00.000Z', payloadJson: '{"sections":[{"kind":"intro"}]}',
      },
      {
        questionId: 'q_hash_1', surfaceType: 'collocations', version: 'legacy-coll-v0',
        sourceHash: 'old', generatedAt: '2026-12-19T00:00:00.000Z', payloadJson: '{"groups":[{"title":"Old"}]}',
      },
    ];
    const expectedAbsent = computeSampleSourceHash(question, 'task2', undefined, undefined, undefined);
    expect(computeQuestionSampleSourceHash(question, oldSurfaces)).toBe(expectedAbsent);

    const currentSurfaces: SurfaceRow[] = [
      { ...oldSurfaces[0]!, version: GUIDE_SCHEMA_VERSION },
      { ...oldSurfaces[1]!, version: COLLOCATION_PROMPT_VERSION },
    ];
    expect(computeQuestionSampleSourceHash(question, currentSurfaces)).not.toBe(expectedAbsent);
  });

  it('returns 400 (not 500) on GET /admin/usage-stats with >4-digit year dates', async () => {
    const app = createApp({ verifyClerkToken: verifyTestAdminToken });
    const adminEnv = withAdminEnv(env as WorkerEnv);
    for (const qs of ['from=+010000-01-01', 'from=%2B010000-01-01', 'to=%2B010000-01-01']) {
      const res = await app.fetch(new Request(`http://localhost/admin/usage-stats?${qs}`, { headers: ADMIN_AUTH }), adminEnv);
      expect(res.status).toBe(400);
    }
  });

  it('preserves contentHash on metadata-only PATCH and recomputes when hash-input fields change', async () => {
    const db = createD1Client(env.DB, 'first-primary');
    await db.insert(writingQuestions).values({
      id: 'q_meta_1', contentHash: 'legacy_preserved_hash_001', task: 'task2', type: 'opinion',
      status: 'draft', title: 'Original Title', promptText: 'Original Prompt',
      tagsJson: '["a"]', metaJson: JSON.stringify({ difficulty: 'easy' }),
      createdAt: '2026-12-20T00:00:00.000Z', updatedAt: '2026-12-20T00:00:00.000Z',
    });
    const app = createApp({ verifyClerkToken: verifyTestAdminToken });
    const adminEnv = withAdminEnv(env as WorkerEnv);

    const metaRes = await app.fetch(
      new Request('http://localhost/admin/questions/q_meta_1', {
        method: 'PATCH', headers: EDITOR_JSON,
        body: JSON.stringify({ tags: ['updated'], difficulty: 'hard' }),
      }),
      adminEnv,
    );
    expect(metaRes.status).toBe(200);
    expect((await db.select().from(writingQuestions).where(eq(writingQuestions.id, 'q_meta_1')))[0]?.contentHash)
      .toBe('legacy_preserved_hash_001');

    const titleRes = await app.fetch(
      new Request('http://localhost/admin/questions/q_meta_1', {
        method: 'PATCH', headers: EDITOR_JSON, body: JSON.stringify({ title: 'Changed Title' }),
      }),
      adminEnv,
    );
    expect(titleRes.status).toBe(200);
    expect((await db.select().from(writingQuestions).where(eq(writingQuestions.id, 'q_meta_1')))[0]?.contentHash)
      .not.toBe('legacy_preserved_hash_001');
  });

  it('performs 0 D1 SQL writes on GET /admin/users list across sort modes', async () => {
    await seedCohortGrades(env.DB);
    await seedExpiredUserWithSubmission(env.DB);
    const clerkClient: AdminClerkClient = {
      getUser: async (id) => makeClerkUser(id),
      getUserList: async () => ({ data: [makeClerkUser('u_exp'), makeClerkUser('clerk_u_010')], totalCount: 2 }),
    };
    const app = createApp({
      verifyClerkToken: verifyTestAdminToken,
      clerkAdminClient: clerkClient,
      now: () => new Date('2026-12-20T00:00:00.000Z'),
    });
    const spy = spyD1SqlQueries(withAdminEnv(env as WorkerEnv));

    for (const sort of ['createdAt', 'lastGradedAt']) {
      const res = await app.fetch(
        new Request(`http://localhost/admin/users?sort=${sort}&page=1&limit=10`, { headers: ADMIN_AUTH }),
        spy.env,
      );
      expect(res.status).toBe(200);
    }

    expect(spy.queries.length).toBeGreaterThan(0);
    const writes = spy.queries.filter((q) => /^\s*(INSERT|UPDATE|DELETE|REPLACE|CREATE|DROP|ALTER)\b/i.test(q));
    expect(writes).toEqual([]);
    const db = createD1Client(env.DB, 'first-primary');
    expect((await db.select().from(subscriptions).where(eq(subscriptions.userId, 'u_exp')))[0]?.status).toBe('active');
  });
});
