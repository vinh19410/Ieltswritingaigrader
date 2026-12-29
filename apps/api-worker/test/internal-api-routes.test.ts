import { env } from 'cloudflare:test';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { createD1Client, writingQuestionRawPayloads, writingQuestions } from '@writebuddy/db-d1';
import type { WorkerEnv } from '../src/env';
import { createApp } from '../src/index';
import { ADMIN_TOKEN, clearAdminTables, verifyTestAdminToken, withAdminEnv } from './admin-test-helpers';

const TOKEN = 'internal-routes-token-p2c';
const ACTOR = 'cli:crawl-youpass:test';
const allowLimiter = { limit: async () => ({ success: true }) };
const R2_ENV: Partial<WorkerEnv> = {
  INTERNAL_SERVICE_TOKEN: TOKEN,
  R2_ACCOUNT_ID: 'acct-123',
  R2_BUCKET_NAME: 'writebuddy-media',
  R2_ACCESS_KEY_ID: 'key-id',
  R2_SECRET_ACCESS_KEY: 'key-secret',
  R2_PUBLIC_URL: 'https://r2.writebuddy.io.vn',
};

const makeEnv = (extra: Partial<WorkerEnv> = {}): WorkerEnv => withAdminEnv(env, { ...R2_ENV, ...extra });

const postInternal = (path: string, body: unknown, extraHeaders: Record<string, string> = {}) =>
  new Request(`http://localhost/internal${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'x-actor': ACTOR, 'Content-Type': 'application/json', ...extraHeaders },
    body: JSON.stringify(body),
  });

describe('Internal API routes end-to-end on workerd', () => {
  beforeEach(async () => {
    const db = createD1Client(env.DB, 'first-primary');
    await db.delete(writingQuestionRawPayloads);
    await clearAdminTables(env.DB);
  });

  it('batch-upserts questions + rawPayloads, preserves R2 URL and published status, dedupes in-batch', async () => {
    const app = createApp({ internalRateLimiter: allowLimiter });
    const db = createD1Client(env.DB, 'first-primary');
    const r2Url = 'https://r2.writebuddy.io.vn/writing-questions/a1.png';

    const res1 = await app.fetch(
      postInternal('/writing-questions/batch-upsert', {
        items: [
          { contentHash: 'h_dup', task: 'task1', type: 'bar chart', title: 'Old', promptText: 'P1', sourceUrl: 'https://youpass.vn/q/1', sourceImageUrl: r2Url, rawPayload: { raw: 1 } },
          { contentHash: 'h_dup', task: 'task1', type: 'bar chart', title: 'Win', promptText: 'P1b', sourceUrl: 'https://youpass.vn/q/1', sourceImageUrl: r2Url, rawPayload: { raw: 2 } },
        ],
      }),
      makeEnv(),
    );
    expect(res1.status).toBe(200);
    const body1 = (await res1.json()) as { inserted: number; updated: number; ids: string[] };
    expect(body1.inserted).toBe(1);
    expect(body1.updated).toBe(0);

    await db.update(writingQuestions).set({ status: 'published' }).where(eq(writingQuestions.id, body1.ids[0]));

    const res2 = await app.fetch(
      postInternal('/writing-questions/batch-upsert', {
        items: [{ contentHash: 'h_dup', task: 'task1', type: 'bar chart', status: 'draft', title: 'Recrawl', promptText: 'P1b', sourceImageUrl: 'https://cms.youpass.vn/assets/a1' }],
      }),
      makeEnv(),
    );
    expect(res2.status).toBe(200);
    expect(await res2.json()).toEqual({ inserted: 0, updated: 1, ids: body1.ids });

    const res3 = await app.fetch(
      postInternal('/writing-questions/batch-upsert', {
        items: [{ contentHash: 'h_dup', task: 'task1', type: 'bar chart', title: 'NullImg', promptText: 'P1b', sourceImageUrl: null }],
      }),
      makeEnv(),
    );
    expect(res3.status).toBe(200);

    const [row] = await db.select().from(writingQuestions).where(eq(writingQuestions.id, body1.ids[0]));
    expect(row.status).toBe('published');
    expect(row.sourceImageUrl).toBe(r2Url);
    expect(row.sourceUrl).toBe('https://youpass.vn/q/1');

    const [rawRow] = await db.select().from(writingQuestionRawPayloads).where(eq(writingQuestionRawPayloads.questionId, body1.ids[0]));
    expect(JSON.parse(rawRow.rawPayloadJson!)).toEqual({ raw: 2 });
  });

  it('keeps an image an admin made when the question is crawled again, but updates crawled images', async () => {
    const app = createApp({ internalRateLimiter: allowLimiter });
    const db = createD1Client(env.DB, 'first-primary');
    const imageBase = 'https://r2.writebuddy.io.vn/writing-questions';
    const adminImage = `${imageBase}/manual/q_admin-0b0e6f5c-1111-4222-8333-444455556666.png`;
    const crawl = async (contentHash: string, sourceImageUrl: string) => {
      const res = await app.fetch(
        postInternal('/writing-questions/batch-upsert', {
          items: [{ contentHash, task: 'task1', type: 'bar chart', title: 'Chart', promptText: 'P', sourceImageUrl }],
        }),
        makeEnv(),
      );
      expect(res.status).toBe(200);
    };
    const storedImage = async (contentHash: string) =>
      (await db.select().from(writingQuestions).where(eq(writingQuestions.contentHash, contentHash)))[0]?.sourceImageUrl;

    await crawl('h_admin', `${imageBase}/a1.png`);
    await db.update(writingQuestions).set({ sourceImageUrl: adminImage }).where(eq(writingQuestions.contentHash, 'h_admin'));
    await crawl('h_admin', `${imageBase}/a1.png`);
    expect(await storedImage('h_admin')).toBe(adminImage);

    await crawl('h_crawled', `${imageBase}/a2.png`);
    await crawl('h_crawled', `${imageBase}/a2-new.png`);
    expect(await storedImage('h_crawled')).toBe(`${imageBase}/a2-new.png`);
  });

  it('supports lookup-hashes and orphan-candidates (published only)', async () => {
    const app = createApp({ internalRateLimiter: allowLimiter });
    const db = createD1Client(env.DB, 'first-primary');
    await db.insert(writingQuestions).values([
      { id: 'q_pub', contentHash: 'h_old_pub', task: 'task2', type: 'discussion', status: 'published', title: 'Pub', promptText: 'P', sourceUrl: 'https://youpass.vn/q/10', tagsJson: '[]', createdAt: '2026-12-20T00:00:00.000Z', updatedAt: '2026-12-20T00:00:00.000Z' },
      { id: 'q_drf', contentHash: 'h_old_drf', task: 'task2', type: 'discussion', status: 'draft', title: 'Draft', promptText: 'D', sourceUrl: 'https://youpass.vn/q/20', tagsJson: '[]', createdAt: '2026-12-20T00:00:00.000Z', updatedAt: '2026-12-20T00:00:00.000Z' },
    ]);

    const lookupRes = await app.fetch(postInternal('/writing-questions/lookup-hashes', { contentHashes: ['h_old_pub', 'h_missing'] }), makeEnv());
    expect(lookupRes.status).toBe(200);
    expect(await lookupRes.json()).toEqual({ existingHashes: ['h_old_pub'] });

    const orphanRes = await app.fetch(
      postInternal('/writing-questions/orphan-candidates', {
        records: [
          { sourceUrl: 'https://youpass.vn/q/10', contentHash: 'h_new_10' },
          { sourceUrl: 'https://youpass.vn/q/20', contentHash: 'h_new_20' },
        ],
      }),
      makeEnv(),
    );
    expect(orphanRes.status).toBe(200);
    expect(await orphanRes.json()).toEqual({
      orphanCandidates: [{ sourceUrl: 'https://youpass.vn/q/10', publishedHash: 'h_old_pub', newHash: 'h_new_10' }],
    });
  });

  it('enforces crawl-runs Idempotency-Key (201 -> 200) and reads via GET /admin/questions/crawl-status', async () => {
    const app = createApp({ internalRateLimiter: allowLimiter, verifyAuthToken: verifyTestAdminToken });
    const payload = {
      status: 'success',
      stats: { source: 'youpass', read: 10, valid: 10, invalid: 0, inserted: 3, updated: 7, triggeredBy: 'manual' },
      orphanCandidates: [{ sourceUrl: 'https://youpass.vn/q/1', publishedHash: 'a', newHash: 'b' }],
      startedAt: '2026-12-20T01:00:00Z',
      finishedAt: '2026-12-20T01:02:00Z',
    };

    expect((await app.fetch(postInternal('/crawl-runs', payload), makeEnv())).status).toBe(400);
    const first = await app.fetch(postInternal('/crawl-runs', payload, { 'Idempotency-Key': 'run-key-1' }), makeEnv());
    expect(first.status).toBe(201);
    const firstBody = (await first.json()) as { id: string; deduplicated: boolean };
    expect(firstBody.deduplicated).toBe(false);

    const retry = await app.fetch(postInternal('/crawl-runs', payload, { 'Idempotency-Key': 'run-key-1' }), makeEnv());
    expect(retry.status).toBe(200);
    expect(await retry.json()).toEqual({ id: firstBody.id, idempotencyKey: 'run-key-1', status: 'success', deduplicated: true });

    const adminRes = await app.fetch(new Request('http://localhost/admin/questions/crawl-status', { headers: { Authorization: `Bearer ${ADMIN_TOKEN}` } }), makeEnv());
    expect(adminRes.status).toBe(200);
    const statusBody = (await adminRes.json()) as { running: boolean; lastRun: { inserted: number; orphanCandidatesCount: number } };
    expect(statusBody.running).toBe(false);
    expect(statusBody.lastRun.inserted).toBe(3);
    expect(statusBody.lastRun.orphanCandidatesCount).toBe(1);
  });

  it('validates /internal/uploads/presign prefix, traversal, size <= 8 MB, and R2 config', async () => {
    const app = createApp({ internalRateLimiter: allowLimiter });
    expect((await app.fetch(postInternal('/uploads/presign', { objectKey: 'tmp/a.png', contentType: 'image/png', sizeBytes: 100 }), makeEnv())).status).toBe(400);
    expect((await app.fetch(postInternal('/uploads/presign', { objectKey: 'writing-questions/../a.png', contentType: 'image/png', sizeBytes: 100 }), makeEnv())).status).toBe(400);
    expect((await app.fetch(postInternal('/uploads/presign', { objectKey: 'writing-questions/a.png', contentType: 'image/png', sizeBytes: 8 * 1024 * 1024 + 1 }), makeEnv())).status).toBe(400);
    expect((await app.fetch(postInternal('/uploads/presign', { objectKey: 'writing-questions/a.png', contentType: 'image/png', sizeBytes: 100 }), makeEnv({ R2_ACCESS_KEY_ID: '' }))).status).toBe(503);

    const ok = await app.fetch(postInternal('/uploads/presign', { objectKey: 'writing-questions/asset-1.png', contentType: 'image/png', sizeBytes: 1024 }), makeEnv());
    expect(ok.status).toBe(200);
    const body = (await ok.json()) as { uploadUrl: string; publicUrl?: string };
    expect(body.uploadUrl).toContain('r2.cloudflarestorage.com');
    expect(body.publicUrl).toBe('https://r2.writebuddy.io.vn/writing-questions/asset-1.png');
  });

  it('enforces CAS preconditions, 404, 400, and 409 on /internal/writing-questions/:id/surfaces', async () => {
    const app = createApp({ internalRateLimiter: allowLimiter });
    const db = createD1Client(env.DB, 'first-primary');
    await db.insert(writingQuestions).values({
      id: 'q_surf', contentHash: 'h_surf', task: 'task2', type: 'discussion', status: 'draft',
      title: 'Surface Q', promptText: 'Prompt', tagsJson: '[]',
      createdAt: '2026-12-20T00:00:00.000Z', updatedAt: '2026-12-20T00:00:00.000Z',
    });

    expect((await app.fetch(postInternal('/writing-questions/missing/surfaces', { action: 'delete', surfaceType: 'writing_guide' }), makeEnv())).status).toBe(404);
    expect((await app.fetch(postInternal('/writing-questions/q_surf/surfaces', { action: 'upsert', surfaceType: 'writing_guide', version: 'v1', sourceHash: 's1', generatedAt: 'bad-ts', payload: { ok: 1 } }), makeEnv())).status).toBe(400);
    expect((await app.fetch(postInternal('/writing-questions/q_surf/surfaces', { action: 'upsert', surfaceType: 'writing_guide', version: 'v1', sourceHash: 's1', generatedAt: '2026-12-20T01:00:00.000Z', payload: { v: 1 } }), makeEnv())).status).toBe(200);
    expect((await app.fetch(postInternal('/writing-questions/q_surf/surfaces', { action: 'upsert', surfaceType: 'writing_guide', version: 'v1', sourceHash: 's2', generatedAt: '2026-12-20T01:05:00.000Z', payload: { v: 2 } }), makeEnv())).status).toBe(409);
    expect((await app.fetch(postInternal('/writing-questions/q_surf/surfaces', { action: 'upsert', surfaceType: 'writing_guide', version: 'v1', sourceHash: 's2', generatedAt: '2026-12-20T01:05:00.000Z', payload: { v: 2 }, expectedSourceHash: 'wrong' }), makeEnv())).status).toBe(409);
    expect((await app.fetch(postInternal('/writing-questions/q_surf/surfaces', { action: 'upsert', surfaceType: 'writing_guide', version: 'v1', sourceHash: 's2', generatedAt: '2026-12-20T01:05:00.000Z', payload: { v: 2 }, expectedSourceHash: 's1' }), makeEnv())).status).toBe(200);
    expect((await app.fetch(postInternal('/writing-questions/q_surf/surfaces', { action: 'delete', surfaceType: 'writing_guide', version: 'v1', expectedSourceHash: 's1' }), makeEnv())).status).toBe(409);

    const del = await app.fetch(postInternal('/writing-questions/q_surf/surfaces', { action: 'delete', surfaceType: 'writing_guide', version: 'v1', expectedSourceHash: 's2' }), makeEnv());
    expect(del.status).toBe(200);
    expect(await del.json()).toEqual({ deleted: 1, action: 'delete' });
  });
});
