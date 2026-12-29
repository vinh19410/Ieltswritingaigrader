import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';
import { crawlRuns, createD1Client } from '@writebuddy/db-d1';
import type { WorkerEnv } from '../src/env';
import { createApp } from '../src/index';
import { seedFailedCrawlRun } from './admin-seed-helpers';
import {
  clearAdminTables,
  EDITOR_TOKEN,
  makePngBytes,
  verifyTestAdminToken,
  withAdminEnv,
} from './admin-test-helpers';
import {
  VALID_COLLOCATIONS,
  VALID_TASK2_GUIDE,
  VALID_TASK2_SAMPLE_ESSAY,
} from './fixtures';

const EDITOR_HEADERS = { Authorization: `Bearer ${EDITOR_TOKEN}`, 'Content-Type': 'application/json' };
const EDITOR_AUTH = { Authorization: `Bearer ${EDITOR_TOKEN}` };

describe('Admin Writing Questions, R2 Upload, Crawl Status & Learning Surfaces', () => {
  beforeEach(async () => {
    await clearAdminTables(env.DB);
  });

  it('handles CRUD, duplicate 409, literal route ordering, bulk-status via json_each, and crawl-status redaction', async () => {
    await seedFailedCrawlRun(env.DB);
    const app = createApp({ verifyAuthToken: verifyTestAdminToken, now: () => new Date('2026-12-20T02:00:00.000Z') });
    const adminEnv = withAdminEnv(env as WorkerEnv);

    // Literal GET /admin/questions/crawl-status is NOT swallowed by :id
    const crawlRes = await app.fetch(new Request('http://localhost/admin/questions/crawl-status', { headers: EDITOR_AUTH }), adminEnv);
    expect(crawlRes.status).toBe(200);
    const crawlBody = (await crawlRes.json()) as {
      running: boolean;
      lastRun: { error?: string; orphanCandidatesCount: number; orphanCandidates?: unknown };
    };
    expect(crawlBody.running).toBe(false);
    expect(crawlBody.lastRun.orphanCandidatesCount).toBe(1);
    expect(crawlBody.lastRun.orphanCandidates).toBeUndefined();
    expect(crawlBody.lastRun.error).toContain('[redacted]');
    expect(crawlBody.lastRun.error).not.toContain('youpass.vn');
    expect(crawlBody.lastRun.error).not.toContain('user:pass');
    expect(crawlBody.lastRun.error).not.toContain('mongodb+srv://');
    expect(crawlBody.lastRun.error!.length).toBeLessThanOrEqual(201);

    // POST /admin/questions/crawl -> 503 unset, 409 when running <30m
    expect((await app.fetch(new Request('http://localhost/admin/questions/crawl', { method: 'POST', headers: EDITOR_AUTH }), adminEnv)).status).toBe(503);
    const db = createD1Client(env.DB, 'first-primary');
    await db.insert(crawlRuns).values({
      id: 'run_active', idempotencyKey: 'idem_active', status: 'running', statsJson: '{}',
      startedAt: '2026-12-20T01:50:00.000Z', finishedAt: null,
    });
    const conflictRes = await app.fetch(new Request('http://localhost/admin/questions/crawl', { method: 'POST', headers: EDITOR_AUTH }), adminEnv);
    expect(conflictRes.status).toBe(409);
    expect(await conflictRes.json()).toEqual({ started: false, running: true });

    // Create + duplicate 409 + literal PATCH bulk-status
    const createBody = JSON.stringify({
      task: 'task2', type: 'opinion', title: 'Remote Work Impact',
      prompt: 'Some people prefer remote work. Discuss both views.', tags: ['work'], difficulty: 'medium',
    });
    const createdRes = await app.fetch(new Request('http://localhost/admin/questions', { method: 'POST', headers: EDITOR_HEADERS, body: createBody }), adminEnv);
    expect(createdRes.status).toBe(201);
    const created = (await createdRes.json()) as { id: string; status: string; difficulty: string };
    expect(created).toMatchObject({ status: 'draft', difficulty: 'medium' });
    expect((await app.fetch(new Request('http://localhost/admin/questions', { method: 'POST', headers: EDITOR_HEADERS, body: createBody }), adminEnv)).status).toBe(409);

    const created2 = (await (
      await app.fetch(
        new Request('http://localhost/admin/questions', {
          method: 'POST', headers: EDITOR_HEADERS,
          body: JSON.stringify({
            task: 'task2', type: 'discussion', title: 'Urban Transit',
            prompt: 'Public transit should be free in large cities.',
          }),
        }),
        adminEnv,
      )
    ).json()) as { id: string };
    const created3 = (await (
      await app.fetch(
        new Request('http://localhost/admin/questions', {
          method: 'POST', headers: EDITOR_HEADERS,
          body: JSON.stringify({
            task: 'task1', type: 'bar chart', title: 'Energy Output',
            prompt: 'Summarize the bar chart of renewable energy output.',
          }),
        }),
        adminEnv,
      )
    ).json()) as { id: string };

    const bulkRes = await app.fetch(
      new Request('http://localhost/admin/questions/bulk-status', {
        method: 'PATCH', headers: EDITOR_HEADERS,
        body: JSON.stringify({ ids: [created.id, created2.id, created3.id], status: 'published' }),
      }),
      adminEnv,
    );
    expect(bulkRes.status).toBe(200);
    expect(await bulkRes.json()).toEqual({ matchedCount: 3 });
  });

  it('uploads image via R2_BUCKET.put() enforcing <=10MB (413) and magic-bytes/MIME allowlist', async () => {
    const app = createApp({ verifyAuthToken: verifyTestAdminToken });
    const adminEnv = withAdminEnv(env as WorkerEnv);

    const upload = (fields: { questionId: string; existingImageUrl?: string }, bytes: Uint8Array<ArrayBuffer>) => {
      const form = new FormData();
      form.set('file', new File([bytes], 'chart.png', { type: 'image/png' }));
      for (const [name, value] of Object.entries(fields)) form.set(name, value);
      return app.fetch(new Request('http://localhost/admin/questions/upload-image', { method: 'POST', headers: EDITOR_AUTH, body: form }), adminEnv);
    };
    const publicPrefix = 'https://r2.writebuddy.io.vn/';
    const readStoredSize = async (imageUrl: string) =>
      (await (await env.R2_BUCKET!.get(imageUrl.slice(publicPrefix.length)))!.arrayBuffer()).byteLength;

    const firstBytes = makePngBytes(32);
    const firstRes = await upload({ questionId: 'q_upload_1' }, firstBytes);
    expect(firstRes.status).toBe(200);
    const first = (await firstRes.json()) as { imageUrl: string };
    expect(first.imageUrl).toMatch(/^https:\/\/r2\.writebuddy\.io\.vn\/writing-questions\/manual\/q_upload_1-[0-9a-f-]{36}\.png$/);

    // Images are cached by address, so a replacement must never reuse one. Older web tabs still send the old address.
    const secondBytes = makePngBytes(64);
    const secondRes = await upload({ questionId: 'q_upload_1', existingImageUrl: first.imageUrl }, secondBytes);
    const second = (await secondRes.json()) as { imageUrl: string };
    expect(second.imageUrl).not.toBe(first.imageUrl);
    expect(await readStoredSize(first.imageUrl)).toBe(firstBytes.byteLength);
    expect(await readStoredSize(second.imageUrl)).toBe(secondBytes.byteLength);

    for (const questionId of ['../x', 'a/b', 'a?b', 'x'.repeat(65)]) {
      expect((await upload({ questionId }, makePngBytes(32))).status).toBe(400);
    }

    const spoofForm = new FormData();
    spoofForm.set('file', new File([new TextEncoder().encode('not-a-png')], 'fake.png', { type: 'image/png' }));
    expect((await app.fetch(new Request('http://localhost/admin/questions/upload-image', { method: 'POST', headers: EDITOR_AUTH, body: spoofForm }), adminEnv)).status).toBe(400);

    const bigForm = new FormData();
    bigForm.set('file', new File([new Uint8Array(new ArrayBuffer(10 * 1024 * 1024 + 1))], 'huge.png', { type: 'image/png' }));
    expect((await app.fetch(new Request('http://localhost/admin/questions/upload-image', { method: 'POST', headers: EDITOR_AUTH, body: bigForm }), adminEnv)).status).toBe(413);
  });

  it('serves learning surfaces GET/PATCH/generate and enforces 409 for archived & missing current deps', async () => {
    let aiCalls = 0;
    const app = createApp({
      verifyAuthToken: verifyTestAdminToken,
      completeChat: async ({ maxTokens }) => {
        aiCalls += 1;
        if (maxTokens === 6_000) return { content: JSON.stringify(VALID_COLLOCATIONS), finishReason: 'stop' };
        if (maxTokens === 12_000) return { content: JSON.stringify(VALID_TASK2_GUIDE), finishReason: 'stop' };
        return { content: JSON.stringify(VALID_TASK2_SAMPLE_ESSAY), finishReason: 'stop' };
      },
    });
    const adminEnv = withAdminEnv(env as WorkerEnv);

    const createdRes = await app.fetch(
      new Request('http://localhost/admin/questions', {
        method: 'POST', headers: EDITOR_HEADERS,
        body: JSON.stringify({
          task: 'task2', type: 'opinion', title: 'Online Education',
          prompt: 'Some argue online education is better than classrooms. To what extent do you agree?',
        }),
      }),
      adminEnv,
    );
    const { id } = (await createdRes.json()) as { id: string };

    expect((await app.fetch(new Request(`http://localhost/admin/questions/${id}/writing-guide`, { headers: EDITOR_AUTH }), adminEnv)).status).toBe(404);
    expect(aiCalls).toBe(0);
    expect((await app.fetch(new Request(`http://localhost/admin/questions/${id}/generate-sample-essay`, { method: 'POST', headers: EDITOR_AUTH }), adminEnv)).status).toBe(409);

    const genGuide = await app.fetch(new Request(`http://localhost/admin/questions/${id}/generate-writing-guide?force=true`, { method: 'POST', headers: EDITOR_AUTH }), adminEnv);
    expect(genGuide.status).toBe(200);
    expect(await genGuide.json()).toMatchObject({ questionId: id, validity: 'current' });
    expect(aiCalls).toBe(1);

    const patchedSections = structuredClone(VALID_TASK2_GUIDE.sections);
    patchedSections[0] = {
      kind: 'intro',
      paraphraseHint: 'Diễn đạt lại vấn đề học trực tuyến bằng ngôn ngữ học thuật chuẩn xác.',
      thesisHint: 'Nêu rõ quan điểm cân bằng về lợi ích và hạn chế của mô hình học số.',
    };
    const patchGuide = await app.fetch(
      new Request(`http://localhost/admin/questions/${id}/writing-guide`, {
        method: 'PATCH', headers: EDITOR_HEADERS, body: JSON.stringify({ sections: patchedSections }),
      }),
      adminEnv,
    );
    expect(patchGuide.status).toBe(200);
    expect(aiCalls).toBe(1);

    // Generate collocations + sample essay on draft (allowUnpublished: true)
    expect((await app.fetch(new Request(`http://localhost/admin/questions/${id}/generate-collocations?force=true`, { method: 'POST', headers: EDITOR_AUTH }), adminEnv)).status).toBe(200);
    const genEssay = await app.fetch(new Request(`http://localhost/admin/questions/${id}/generate-sample-essay?force=true`, { method: 'POST', headers: EDITOR_AUTH }), adminEnv);
    expect(genEssay.status).toBe(200);
    expect(await genEssay.json()).toMatchObject({ questionId: id, validity: 'current', source: 'framework' });

    await app.fetch(new Request(`http://localhost/admin/questions/${id}`, { method: 'DELETE', headers: EDITOR_AUTH }), adminEnv);
    expect((await app.fetch(new Request(`http://localhost/admin/questions/${id}/generate-collocations`, { method: 'POST', headers: EDITOR_AUTH }), adminEnv)).status).toBe(409);
  });
});
