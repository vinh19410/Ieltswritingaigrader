import { createHash } from 'node:crypto';
import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  essayTypeSchema,
  UPLOAD_PRESIGN_MAX_BYTES,
  vocabularyResultSchema,
} from '@writebuddy/contracts';
import { createD1Client, vocabularyCache, writingQuestions } from '@writebuddy/db-d1';
import seedLocalSql from '../scripts/seed-local-d1.sql?raw';
import type { WorkerEnv } from '../src/env';
import { extractBinaryViaOpenAi } from '../src/extraction/openai-file-bridge';
import { resolveVisualHashStream } from '../src/extraction/visual-hash-stream';
import { createApp } from '../src/index';
import {
  downloadBoundedSourceImage,
  validateWatermarkSourceUrl,
} from '../src/services/remove-watermark-io';
import { findCurrentTask1VisualInventory } from '../src/services/surface-task1-guard';
import type { GradingWorkflowParams } from '../src/workflows/grading-types';
import { executeGradingWorkflow } from '../src/workflows/grading-workflow';
import {
  buildValidTask2AiJson,
  clearGradingTables,
  createMockStepRunner,
  SAMPLE_ESSAY_TEXT,
} from './grading-test-helpers';

const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x01, 0x02]);
const AUTH_JSON = { Authorization: 'Bearer tok_local', 'Content-Type': 'application/json' };
const FIXED_NOW = new Date('2026-12-20T12:00:00.000Z');

const localEnv = (overrides: Partial<WorkerEnv> = {}): WorkerEnv =>
  ({
    ...env,
    LOCAL_DEV_MODE: 'true',
    R2_PUBLIC_URL: 'http://localhost:9001/media',
    R2_ACCOUNT_ID: '',
    R2_BUCKET_NAME: '',
    R2_ACCESS_KEY_ID: '',
    R2_SECRET_ACCESS_KEY: '',
    ...overrides,
  }) as WorkerEnv;

describe('Local Dev R2 double-gated flows (P0-3, P0-4, P0-5)', () => {
  beforeEach(async () => {
    await clearGradingTables(env.DB);
  });

  it('fails closed when LOCAL_DEV_MODE is unset across presign, local-put, media, extraction, visual-hash, and watermark', async () => {
    const app = createApp({ verifyAuthToken: async () => ({ sub: 'user_fc' }), now: () => FIXED_NOW });
    const prodEnv = localEnv({ LOCAL_DEV_MODE: undefined });

    const presignRes = await app.fetch(
      new Request('http://localhost:9001/uploads/presign', {
        method: 'POST',
        headers: AUTH_JSON,
        body: JSON.stringify({ filename: 'scan.png', contentType: 'image/png', sizeBytes: PNG_BYTES.byteLength }),
      }),
      prodEnv,
    );
    expect(presignRes.status).toBe(503);

    const putRes = await app.fetch(
      new Request('http://localhost:9001/uploads/local-put?key=tmp/grading-uploads/user_fc/a.png', {
        method: 'PUT',
        headers: { 'Content-Type': 'image/png' },
        body: PNG_BYTES,
      }),
      prodEnv,
    );
    expect(putRes.status).toBe(404);

    await env.R2_BUCKET!.put('writing-questions/manual/fc.png', PNG_BYTES, {
      httpMetadata: { contentType: 'image/png' },
    });
    const mediaRes = await app.fetch(
      new Request('http://localhost:9001/media/writing-questions/manual/fc.png'),
      prodEnv,
    );
    expect(mediaRes.status).toBe(404);

    const uploadKey = 'tmp/grading-uploads/user_fc/scan.png';
    await env.R2_BUCKET!.put(uploadKey, PNG_BYTES, { httpMetadata: { contentType: 'image/png' } });
    await expect(
      extractBinaryViaOpenAi(
        { userId: 'user_fc', r2UploadKey: uploadKey, filename: 'scan.png', contentType: 'image/png' },
        prodEnv,
      ),
    ).rejects.toMatchObject({ status: 503 });

    const vh = await resolveVisualHashStream(
      'http://localhost:9001/media/writing-questions/manual/fc.png',
      { defaultHosts: ['cms.youpass.vn'], r2PublicUrl: 'http://localhost:9001/media' },
      async () => { throw new Error('must not fetch'); },
      { enabled: false, bucket: env.R2_BUCKET },
    );
    expect(vh).toBeUndefined();

    expect(() =>
      validateWatermarkSourceUrl('http://localhost:9001/media/writing-questions/manual/fc.png', prodEnv),
    ).toThrow();
    await expect(
      downloadBoundedSourceImage('http://localhost:9001/media/writing-questions/manual/fc.png', prodEnv),
    ).rejects.toMatchObject({ status: 400 });
  });

  it('runs local presign -> local-put validation & upload -> data URL extraction -> POST /grading/from-file', async () => {
    let currentNow = new Date(FIXED_NOW.getTime());
    const launched: GradingWorkflowParams[] = [];
    const app = createApp({
      verifyAuthToken: async () => ({ sub: 'user_loc1' }),
      now: () => currentNow,
      createGradingWorkflow: async ({ params }) => { launched.push(params); },
    });
    const testEnv = localEnv();

    const presignRes = await app.fetch(
      new Request('http://localhost:9001/uploads/presign', {
        method: 'POST',
        headers: AUTH_JSON,
        body: JSON.stringify({ filename: 'essay.png', contentType: 'image/png', sizeBytes: PNG_BYTES.byteLength }),
      }),
      testEnv,
    );
    expect(presignRes.status).toBe(200);
    const { uploadUrl, objectKey } = (await presignRes.json()) as {
      uploadUrl: string;
      objectKey: string;
      expiresAt: string;
    };
    expect(objectKey.startsWith('tmp/grading-uploads/user_loc1/')).toBe(true);
    expect(new URL(uploadUrl).pathname).toBe('/uploads/local-put');

    // Reject bad signature (403)
    const badSigUrl = new URL(uploadUrl);
    badSigUrl.searchParams.set('sig', '0'.repeat(64));
    expect(
      (await app.fetch(new Request(badSigUrl, { method: 'PUT', headers: { 'Content-Type': 'image/png' }, body: PNG_BYTES }), testEnv)).status,
    ).toBe(403);

    // Reject key outside tmp/grading-uploads/ (400)
    const badKeyUrl = new URL(uploadUrl);
    badKeyUrl.searchParams.set('key', 'writing-questions/manual/escape.png');
    expect(
      (await app.fetch(new Request(badKeyUrl, { method: 'PUT', headers: { 'Content-Type': 'image/png' }, body: PNG_BYTES }), testEnv)).status,
    ).toBe(400);

    // Reject mismatched Content-Type (400)
    expect(
      (await app.fetch(new Request(uploadUrl, { method: 'PUT', headers: { 'Content-Type': 'image/jpeg' }, body: PNG_BYTES }), testEnv)).status,
    ).toBe(400);

    // Reject mismatched sizeBytes (400)
    expect(
      (await app.fetch(new Request(uploadUrl, { method: 'PUT', headers: { 'Content-Type': 'image/png' }, body: PNG_BYTES.slice(0, 4) }), testEnv)).status,
    ).toBe(400);

    // Reject payload exceeding UPLOAD_PRESIGN_MAX_BYTES (413)
    expect(
      (
        await app.fetch(
          new Request(uploadUrl, {
            method: 'PUT',
            headers: {
              'Content-Type': 'image/png',
              'Content-Length': String(UPLOAD_PRESIGN_MAX_BYTES + 1),
            },
            body: PNG_BYTES,
          }),
          testEnv,
        )
      ).status,
    ).toBe(413);

    // Reject non-loopback host even with LOCAL_DEV_MODE=true (404)
    const remoteUrl = new URL(uploadUrl);
    remoteUrl.protocol = 'https:';
    remoteUrl.host = 'api.writebuddy.io.vn';
    expect(
      (await app.fetch(new Request(remoteUrl, { method: 'PUT', headers: { 'Content-Type': 'image/png' }, body: PNG_BYTES }), testEnv)).status,
    ).toBe(404);

    // Reject expired URL (403)
    currentNow = new Date(FIXED_NOW.getTime() + 301_000);
    expect(
      (await app.fetch(new Request(uploadUrl, { method: 'PUT', headers: { 'Content-Type': 'image/png' }, body: PNG_BYTES }), testEnv)).status,
    ).toBe(403);
    currentNow = new Date(FIXED_NOW.getTime());

    // Valid PUT -> 200
    const okPut = await app.fetch(
      new Request(uploadUrl, { method: 'PUT', headers: { 'Content-Type': 'image/png' }, body: PNG_BYTES }),
      testEnv,
    );
    expect(okPut.status).toBe(200);

    // Direct extractBinaryViaOpenAi uses data:image/png;base64,... fallback
    let seenDataUrl = '';
    const directText = await extractBinaryViaOpenAi(
      { userId: 'user_loc1', r2UploadKey: objectKey, filename: 'essay.png', contentType: 'image/png' },
      testEnv,
      {
        extractViaOpenAiFileBridge: async (args) => {
          seenDataUrl = args.presignedGetUrl ?? '';
          return SAMPLE_ESSAY_TEXT;
        },
      },
    );
    expect(seenDataUrl.startsWith('data:image/png;base64,')).toBe(true);
    expect(directText).toBe(SAMPLE_ESSAY_TEXT);

    // Full POST /grading/from-file -> workflow execution succeeds
    const submitRes = await app.fetch(
      new Request('http://localhost:9001/grading/from-file', {
        method: 'POST',
        headers: { ...AUTH_JSON, 'Idempotency-Key': 'local-put-grade-1' },
        body: JSON.stringify({
          r2UploadKey: objectKey,
          filename: 'essay.png',
          contentType: 'image/png',
          question: 'Discuss public transport investment.',
          task: 'task2',
          type: 'opinion',
        }),
      }),
      testEnv,
    );
    expect(submitRes.status).toBe(202);
    expect(launched).toHaveLength(1);

    const outcome = await executeGradingWorkflow(launched[0]!, testEnv, createMockStepRunner().step, {
      extractViaOpenAiFileBridge: async (args) => {
        expect(args.presignedGetUrl?.startsWith('data:image/png;base64,')).toBe(true);
        return SAMPLE_ESSAY_TEXT;
      },
      gradeWithOpenAi: async () => ({
        content: buildValidTask2AiJson(),
        finishReason: 'stop',
        usage: { model: 'gpt-6-luna', promptTokens: 100, completionTokens: 100, totalTokens: 200 },
      }),
    });
    expect(outcome.status).toBe('completed');
  });

  it('serves GET /media/writing-questions/* in local dev and blocks tmp/*, traversal, and non-loopback', async () => {
    const app = createApp();
    const testEnv = localEnv();
    await env.R2_BUCKET!.put('writing-questions/manual/chart1.png', PNG_BYTES, {
      httpMetadata: { contentType: 'image/png' },
    });
    await env.R2_BUCKET!.put('tmp/grading-uploads/user_1/private.png', PNG_BYTES, {
      httpMetadata: { contentType: 'image/png' },
    });

    const ok = await app.fetch(
      new Request('http://localhost:9001/media/writing-questions/manual/chart1.png'),
      testEnv,
    );
    expect(ok.status).toBe(200);
    expect(ok.headers.get('Content-Type')).toBe('image/png');
    expect(ok.headers.get('Cache-Control')).toBe('public, max-age=300');
    expect(ok.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(new Uint8Array(await ok.arrayBuffer())).toEqual(PNG_BYTES);

    expect(
      (await app.fetch(new Request('http://localhost:9001/media/tmp/grading-uploads/user_1/private.png'), testEnv)).status,
    ).toBe(404);
    expect(
      (await app.fetch(new Request('http://localhost:9001/media/writing-questions/%2e%2e/tmp/grading-uploads/user_1/private.png'), testEnv)).status,
    ).toBe(404);
    expect(
      (await app.fetch(new Request('http://localhost:9001/media/writing-questions//chart1.png'), testEnv)).status,
    ).toBe(404);
    expect(
      (await app.fetch(new Request('http://localhost:9001/media/writing-questions/%252e%252e/tmp/grading-uploads/user_1/private.png'), testEnv)).status,
    ).toBe(404);
    expect(
      (await app.fetch(new Request('https://api.writebuddy.io.vn/media/writing-questions/manual/chart1.png'), testEnv)).status,
    ).toBe(404);
  });

  it('reads directly from R2 in resolveVisualHashStream and remove-watermark-io in local dev without self-fetch', async () => {
    const testEnv = localEnv();
    const key = 'writing-questions/manual/direct-read.png';
    const mediaUrl = `http://localhost:9001/media/${key}`;
    await env.R2_BUCKET!.put(key, PNG_BYTES, { httpMetadata: { contentType: 'image/png' } });

    const forbiddenFetch = async () => {
      throw new Error('self-fetch should not occur in local dev R2 direct read');
    };

    const visual = await resolveVisualHashStream(
      mediaUrl,
      { defaultHosts: ['cms.youpass.vn'], r2PublicUrl: 'http://localhost:9001/media' },
      forbiddenFetch,
      { enabled: true, bucket: env.R2_BUCKET },
    );
    expect(visual).toEqual({
      contentHash: createHash('sha256').update(PNG_BYTES).digest('hex'),
      url: mediaUrl,
      contentType: 'image/png',
      byteLength: PNG_BYTES.byteLength,
    });

    expect(validateWatermarkSourceUrl(mediaUrl, testEnv)).toBe(mediaUrl);
    const downloaded = await downloadBoundedSourceImage(mediaUrl, testEnv, forbiddenFetch);
    expect(downloaded).toEqual(PNG_BYTES);

    // Missing R2_BUCKET binding in local dev fails fast with 503 (never falls through to fetchImpl)
    await expect(
      downloadBoundedSourceImage(mediaUrl, { ...testEnv, R2_BUCKET: undefined }, forbiddenFetch),
    ).rejects.toMatchObject({ status: 503 });

    // Missing R2 key -> 502; tmp/* key rejected -> 400
    await expect(
      downloadBoundedSourceImage('http://localhost:9001/media/writing-questions/manual/missing.png', testEnv, forbiddenFetch),
    ).rejects.toMatchObject({ status: 502 });
    expect(() =>
      validateWatermarkSourceUrl('http://localhost:9001/media/tmp/grading-uploads/user_1/a.png', testEnv),
    ).toThrow();
  });

  it('validates all seeded rows in scripts/seed-local-d1.sql against essayTypeSchema, findCurrentTask1VisualInventory, and vocabularyResultSchema', async () => {
    const statements = seedLocalSql
      .split('\n')
      .filter((line) => !line.trimStart().startsWith('--'))
      .join('\n')
      .split(/;\s*(?:\n|$)/)
      .map((s) => s.trim())
      .filter(Boolean);

    for (const stmt of statements) {
      await env.DB.prepare(stmt).run();
    }

    const db = createD1Client(env.DB, 'first-primary');
    const questions = await db.select().from(writingQuestions);
    expect(questions.length).toBeGreaterThanOrEqual(4);
    for (const q of questions) {
      expect(essayTypeSchema.safeParse(q.type).success).toBe(true);
      if (q.task === 'task1') {
        const inv = findCurrentTask1VisualInventory(q);
        expect(inv).toBeDefined();
      }
    }

    const vocabRows = await db.select().from(vocabularyCache);
    expect(vocabRows.length).toBeGreaterThanOrEqual(5);
    for (const v of vocabRows) {
      const parsed = vocabularyResultSchema.safeParse(JSON.parse(v.payloadJson));
      expect(parsed.success).toBe(true);
    }
  });
});
