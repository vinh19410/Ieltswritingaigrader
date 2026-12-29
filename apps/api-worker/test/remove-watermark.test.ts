import { env } from 'cloudflare:test';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { createD1Client, writingQuestions } from '@writebuddy/db-d1';
import type { WorkerEnv } from '../src/env';
import { createApp } from '../src/index';
import {
  decodeBase64Chunked64KB,
  downloadBoundedSourceImage,
  REMOVE_WATERMARK_MAX_BYTES,
} from '../src/services/remove-watermark-core';
import {
  executeRemoveWatermarkWorkflow,
  type RemoveWatermarkWorkflowParams,
} from '../src/workflows/remove-watermark-workflow';
import {
  clearAdminTables,
  EDITOR_TOKEN,
  makePngBytes,
  verifyTestAdminToken,
  withAdminEnv,
} from './admin-test-helpers';
import { createD1StepSpy, createMockStepRunner } from './grading-test-helpers';

const YOUPASS_ASSET_ID = '11111111-2222-3333-4444-555555555555';
const YOUPASS_URL = `https://cms.youpass.vn/assets/${YOUPASS_ASSET_ID}`;
const R2_PUBLIC_URL = 'https://r2.writebuddy.io.vn';
const UUID = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}';

function uniqueImageUrl(questionId: string): RegExp {
  return new RegExp(`^${R2_PUBLIC_URL}/writing-questions/manual/${questionId}-${UUID}\\.png$`);
}

async function readStoredImage(imageUrl: string): Promise<Uint8Array | null> {
  const stored = await env.R2_BUCKET!.get(imageUrl.slice(R2_PUBLIC_URL.length + 1));
  return stored ? new Uint8Array(await stored.arrayBuffer()) : null;
}

describe('RemoveWatermarkWorkflow & Chunked 64 KB Zero-OOM Engine', () => {
  beforeEach(async () => {
    await clearAdminTables(env.DB);
  });

  it('decodes multi-chunk (>130 KB) base64 byte-for-byte via decodeBase64Chunked64KB', () => {
    for (const size of [1, 2, 3, 131_072 + 17]) {
      const expected = new Uint8Array(size);
      for (let i = 0; i < size; i += 1) expected[i] = (i * 73 + 19) & 0xff;
      const decoded = decodeBase64Chunked64KB(Buffer.from(expected).toString('base64'));
      expect(Buffer.compare(Buffer.from(decoded), Buffer.from(expected))).toBe(0);
    }
    expect(() => decodeBase64Chunked64KB('not!valid')).toThrow();
  });

  it('rejects >8 MB source image with 413 and cancels the stream immediately', async () => {
    let streamCancelled = false;
    let chunksPulled = 0;
    const oversizedStream = new ReadableStream<Uint8Array>({
      pull(controller) {
        chunksPulled += 1;
        controller.enqueue(new Uint8Array(1024 * 1024));
      },
      cancel() {
        streamCancelled = true;
      },
    });

    const { DB: _db, ...openAiOnlyEnv } = withAdminEnv(env as WorkerEnv);
    await expect(
      downloadBoundedSourceImage(YOUPASS_URL, openAiOnlyEnv, async () =>
        new Response(oversizedStream, { status: 200, headers: { 'Content-Type': 'image/png' } }),
      ),
    ).rejects.toMatchObject({ status: 413 });

    expect(streamCancelled).toBe(true);
    expect(chunksPulled).toBe(9);
    expect(REMOVE_WATERMARK_MAX_BYTES).toBe(8 * 1024 * 1024);
  });

  it('runs Workflow with retries=0, 0 D1 calls in Step 2, R2_BUCKET.put(), and self-heals sourceImageUrl', async () => {
    const db = createD1Client(env.DB, 'first-primary');
    await db.insert(writingQuestions).values({
      id: 'q_wm_1', contentHash: 'hash_q_wm_1', task: 'task1', type: 'bar chart',
      status: 'draft', title: 'Watermarked Chart', promptText: 'Describe the chart.',
      sourceImageUrl: YOUPASS_URL, tagsJson: '[]', metaJson: JSON.stringify({ sourceName: 'youpass' }),
      createdAt: '2026-12-20T00:00:00.000Z', updatedAt: '2026-12-20T00:00:00.000Z',
    });

    const sourcePng = makePngBytes(128);
    const cleanedPng = makePngBytes(98_304); // > 64 KB chunk boundary in base64
    const cleanedB64 = Buffer.from(cleanedPng).toString('base64');
    const runner = createMockStepRunner();
    const spy = createD1StepSpy(withAdminEnv(env as WorkerEnv), runner.getCurrentStep);

    const outcome = await executeRemoveWatermarkWorkflow(
      { questionId: 'q_wm_1', requestedBy: 'u_editor' },
      spy.env,
      runner.step,
      {
        now: () => new Date('2026-12-20T03:00:00.000Z'),
        fetchFn: async () => new Response(sourcePng, { status: 200, headers: { 'Content-Type': 'image/png' } }),
        editWatermarkImage: async (_input, openAiEnv) => {
          expect('DB' in openAiEnv).toBe(false);
          return cleanedB64;
        },
      },
    );

    expect(outcome).toEqual({
      status: 'completed',
      questionId: 'q_wm_1',
      imageUrl: expect.stringMatching(uniqueImageUrl('q_wm_1')),
      r2Key: outcome.imageUrl.slice(R2_PUBLIC_URL.length + 1),
    });
    expect(runner.steps.find((s) => s.name === 'edit-image')?.retries).toBe(0);
    expect(spy.callsByStep['edit-image']).toBeUndefined();

    const stored = await readStoredImage(outcome.imageUrl);
    expect(stored).not.toBeNull();
    expect(Buffer.compare(Buffer.from(stored!), Buffer.from(cleanedPng))).toBe(0);

    const rows = await db.select().from(writingQuestions).where(eq(writingQuestions.id, 'q_wm_1'));
    expect(rows[0]?.sourceImageUrl).toBe(outcome.imageUrl);
    expect(JSON.parse(rows[0]!.metaJson!)).toMatchObject({
      sourceName: 'youpass', imageUrl: outcome.imageUrl, sourceImageUrl: YOUPASS_URL,
    });
  });

  it('writes every result to a new address and keeps the images that were there before', async () => {
    const db = createD1Client(env.DB, 'first-primary');
    const crawledUrl = `${R2_PUBLIC_URL}/writing-questions/${YOUPASS_ASSET_ID}.png`;
    const crawledPng = makePngBytes(48);
    await env.R2_BUCKET!.put(`writing-questions/${YOUPASS_ASSET_ID}.png`, crawledPng);
    await db.insert(writingQuestions).values({
      id: 'q_wm_twice', contentHash: 'hash_q_wm_twice', task: 'task1', type: 'bar chart',
      status: 'published', title: 'Crawled Chart', promptText: 'Describe the chart.',
      sourceImageUrl: crawledUrl, tagsJson: '[]', metaJson: JSON.stringify({ sourceImageUrl: YOUPASS_URL }),
      createdAt: '2026-12-20T00:00:00.000Z', updatedAt: '2026-12-20T00:00:00.000Z',
    });

    const run = (cleaned: Uint8Array) =>
      executeRemoveWatermarkWorkflow(
        { questionId: 'q_wm_twice' },
        withAdminEnv(env as WorkerEnv),
        createMockStepRunner().step,
        {
          fetchFn: async () => new Response(makePngBytes(32), { status: 200 }),
          editWatermarkImage: async () => Buffer.from(cleaned).toString('base64'),
        },
      );
    const first = await run(makePngBytes(64));
    const second = await run(makePngBytes(96));

    expect(first.imageUrl).toMatch(uniqueImageUrl('q_wm_twice'));
    expect(second.imageUrl).toMatch(uniqueImageUrl('q_wm_twice'));
    expect(second.imageUrl).not.toBe(first.imageUrl);
    expect(await readStoredImage(crawledUrl)).toEqual(new Uint8Array(crawledPng));
    expect(await readStoredImage(first.imageUrl)).toEqual(new Uint8Array(makePngBytes(64)));
    expect(await readStoredImage(second.imageUrl)).toEqual(new Uint8Array(makePngBytes(96)));

    const [row] = await db.select().from(writingQuestions).where(eq(writingQuestions.id, 'q_wm_twice'));
    expect(row?.sourceImageUrl).toBe(second.imageUrl);
  });

  it('supports both default sync 200 and ?async=true 202 + job status route', async () => {
    const db = createD1Client(env.DB, 'first-primary');
    await db.insert(writingQuestions).values({
      id: 'q_wm_route', contentHash: 'hash_q_wm_route', task: 'task1', type: 'line graph',
      status: 'published', title: 'Line Graph', promptText: 'Summarize the graph.',
      sourceImageUrl: YOUPASS_URL, tagsJson: '[]',
      createdAt: '2026-12-20T00:00:00.000Z', updatedAt: '2026-12-20T00:00:00.000Z',
    });

    const launched: Array<{ id: string; params: RemoveWatermarkWorkflowParams }> = [];
    const cleanedB64 = Buffer.from(makePngBytes(64)).toString('base64');
    const app = createApp({
      verifyAuthToken: verifyTestAdminToken,
      fetchFn: async () => new Response(makePngBytes(32), { status: 200, headers: { 'Content-Type': 'image/png' } }),
      editWatermarkImage: async () => cleanedB64,
      createRemoveWatermarkWorkflow: async (opts) => { launched.push(opts); },
      getRemoveWatermarkWorkflowStatus: async (jobId) => ({
        status: 'complete',
        output: { jobId, imageUrl: `https://r2.writebuddy.io.vn/writing-questions/${YOUPASS_ASSET_ID}.png` },
      }),
    });
    const adminEnv = withAdminEnv(env as WorkerEnv);
    const auth = { Authorization: `Bearer ${EDITOR_TOKEN}` };

    const syncRes = await app.fetch(new Request('http://localhost/admin/questions/q_wm_route/remove-watermark', { method: 'POST', headers: auth }), adminEnv);
    expect(syncRes.status).toBe(200);
    expect(await syncRes.json()).toMatchObject({
      id: 'q_wm_route',
      imageUrl: expect.stringMatching(uniqueImageUrl('q_wm_route')),
    });

    const asyncRes = await app.fetch(new Request('http://localhost/admin/questions/q_wm_route/remove-watermark?async=true', { method: 'POST', headers: auth }), adminEnv);
    expect(asyncRes.status).toBe(202);
    const asyncBody = (await asyncRes.json()) as { jobId: string; status: string };
    expect(asyncBody.status).toBe('queued');
    expect(launched).toHaveLength(1);

    const statusRes = await app.fetch(new Request(`http://localhost/admin/questions/remove-watermark-jobs/${asyncBody.jobId}`, { headers: auth }), adminEnv);
    expect(statusRes.status).toBe(200);
    expect(await statusRes.json()).toMatchObject({ jobId: asyncBody.jobId, status: 'complete' });
  });
});
