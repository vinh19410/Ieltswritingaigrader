import assert from 'node:assert/strict';
import { copyFile } from 'node:fs/promises';
import { describe, it } from 'node:test';
import { createInternalApiClient } from './internal-api-client';
import {
  createInternalWritingQuestionRepository,
  createPresignedYoupassImagePipeline,
} from './internal-api-repository';
import { findOrphanCandidatesViaInternalApi } from '../writing-question-crawler/find-orphan-candidates';
import { runWritingQuestionImportRecords } from '../writing-question-importer/run-writing-question-import';
import type { HashedWritingQuestionRecord } from '../writing-question-importer/writing-question-import-schema';

interface RecordedReq {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: unknown;
}

const jsonRes = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

describe('InternalApiClient & Repository', () => {
  it('chunks batch-upsert (> 20 items), sends auth/actor/CF Access headers and Idempotency-Key', async () => {
    const calls: RecordedReq[] = [];
    const client = createInternalApiClient({
      baseUrl: 'https://api.writebuddy.io.vn/',
      serviceToken: 'tok_secret_123',
      actor: 'gh-actions:crawl-youpass:manual',
      cfAccessClientId: 'cf-id',
      cfAccessClientSecret: 'cf-secret-xyz',
      fetchImpl: (async (input: string | URL, init?: RequestInit) => {
        const headers = (init?.headers ?? {}) as Record<string, string>;
        const body = typeof init?.body === 'string' ? JSON.parse(init.body) : init?.body;
        calls.push({ url: String(input), method: init?.method ?? 'GET', headers, body });
        if (String(input).endsWith('/batch-upsert')) {
          const items = (body as { items: unknown[] }).items;
          return jsonRes({ inserted: items.length, updated: 0, ids: items.map((_, i) => `id_${i}`) });
        }
        return jsonRes({ id: 'run_1', idempotencyKey: headers['Idempotency-Key'], status: 'success', deduplicated: false }, 201);
      }) as typeof fetch,
    });

    const items = Array.from({ length: 25 }, (_, i) => ({
      contentHash: `h_${i}`,
      task: 'task2' as const,
      type: 'discussion',
      title: `Question ${i}`,
      promptText: `Prompt ${i}`,
    }));
    const upsertRes = await client.batchUpsertWritingQuestions(items);
    assert.equal(upsertRes.inserted, 25);
    assert.equal(upsertRes.ids.length, 25);
    assert.equal(calls.length, 2);
    assert.equal((calls[0].body as { items: unknown[] }).items.length, 20);
    assert.equal((calls[1].body as { items: unknown[] }).items.length, 5);
    assert.equal(calls[0].headers.Authorization, 'Bearer tok_secret_123');
    assert.equal(calls[0].headers['x-actor'], 'gh-actions:crawl-youpass:manual');
    assert.equal(calls[0].headers['CF-Access-Client-Id'], 'cf-id');
    assert.equal(calls[0].headers['CF-Access-Client-Secret'], 'cf-secret-xyz');

    const runRes = await client.createCrawlRun(
      { status: 'success', stats: { read: 25 }, startedAt: '2026-12-20T00:00:00.000Z' },
      'idem-key-42',
    );
    assert.equal(runRes.id, 'run_1');
    assert.equal(calls[2].headers['Idempotency-Key'], 'idem-key-42');
  });

  it('uploads via presign with Content-Type and Content-Length without leaking Bearer token to R2', async () => {
    const calls: RecordedReq[] = [];
    const client = createInternalApiClient({
      baseUrl: 'https://api.writebuddy.io.vn',
      serviceToken: 'tok_secret_123',
      actor: 'cli:test',
      fetchImpl: (async (input: string | URL, init?: RequestInit) => {
        const headers = (init?.headers ?? {}) as Record<string, string>;
        calls.push({ url: String(input), method: init?.method ?? 'GET', headers, body: init?.body });
        if (String(input).endsWith('/internal/uploads/presign')) {
          return jsonRes({
            uploadUrl: 'https://acct.r2.cloudflarestorage.com/bucket/writing-questions/a.png?X-Amz-Signature=ok',
            objectKey: 'writing-questions/a.png',
            expiresAt: '2026-12-20T00:05:00.000Z',
            publicUrl: 'https://r2.writebuddy.io.vn/writing-questions/a.png',
          });
        }
        return new Response('', { status: 200 });
      }) as typeof fetch,
    });

    const uploaded = await client.uploadImageViaPresign('writing-questions/a.png', Buffer.from([137, 80, 78, 71]), 'image/png');
    assert.equal(uploaded.publicUrl, 'https://r2.writebuddy.io.vn/writing-questions/a.png');
    assert.equal(calls[1].method, 'PUT');
    assert.equal(calls[1].headers['Content-Type'], 'image/png');
    assert.equal(calls[1].headers['Content-Length'], '4');
    assert.equal(calls[1].headers.Authorization, undefined);
  });

  it('never leaks serviceToken or CF Access secret in error messages', async () => {
    const client = createInternalApiClient({
      baseUrl: 'https://api.writebuddy.io.vn',
      serviceToken: 'SUPER_SECRET_TOKEN',
      actor: 'cli:test',
      cfAccessClientId: 'id',
      cfAccessClientSecret: 'CF_SUPER_SECRET',
      fetchImpl: (async () => new Response('echo SUPER_SECRET_TOKEN and CF_SUPER_SECRET', { status: 500 })) as typeof fetch,
    });

    await assert.rejects(
      () => client.lookupExistingContentHashes(['h1']),
      (err: unknown) => {
        const msg = (err as Error).message;
        assert.ok(!msg.includes('SUPER_SECRET_TOKEN') && !msg.includes('CF_SUPER_SECRET'));
        assert.match(msg, /\[REDACTED\]/);
        return true;
      },
    );
  });

  it('supports dry-run & apply via InternalWritingQuestionRepository and findOrphanCandidatesViaInternalApi', async () => {
    let captured: Array<Record<string, unknown>> = [];
    const client = createInternalApiClient({
      baseUrl: 'https://api.writebuddy.io.vn',
      serviceToken: 'tok',
      actor: 'cli:test',
      fetchImpl: (async (input: string | URL, init?: RequestInit) => {
        const parsed = JSON.parse(String(init?.body)) as Record<string, unknown>;
        if (String(input).endsWith('/lookup-hashes')) return jsonRes({ existingHashes: [] });
        if (String(input).endsWith('/batch-upsert')) {
          captured = parsed.items as Array<Record<string, unknown>>;
          return jsonRes({ inserted: captured.length, updated: 0, ids: ['q_1'] });
        }
        return jsonRes({ orphanCandidates: [{ sourceUrl: 'https://youpass.vn/q/1', publishedHash: 'old', newHash: 'new' }] });
      }) as typeof fetch,
    });

    const repository = createInternalWritingQuestionRepository(client);
    const rawRecords = [{
      title: 'Chart Title',
      prompt: 'Describe the bar chart.',
      task: 'task1',
      type: 'bar chart',
      imageUrl: 'https://r2.writebuddy.io.vn/writing-questions/1.png',
      sourceImageUrl: 'https://cms.youpass.vn/assets/1',
      sourceUrl: 'https://youpass.vn/q/1',
      difficulty: 'medium',
      tags: ['charts'],
    }];

    const dry = await runWritingQuestionImportRecords({ apply: false, rawRecords, repository, sourceName: 'youpass' });
    assert.equal(dry.summary.wouldInsert, 1);

    const applied = await runWritingQuestionImportRecords({ apply: true, rawRecords, repository, sourceName: 'youpass' });
    assert.equal(applied.summary.inserted, 1);
    assert.equal(captured[0].sourceImageUrl, 'https://r2.writebuddy.io.vn/writing-questions/1.png');
    assert.deepEqual(captured[0].meta, { sourceName: 'youpass', difficulty: 'medium', sourceImageUrl: 'https://cms.youpass.vn/assets/1' });

    const orphans = await findOrphanCandidatesViaInternalApi(client, applied.records as HashedWritingQuestionRecord[]);
    assert.equal(orphans.length, 1);
    assert.equal(orphans[0].publishedHash, 'old');
  });

  it('presigned image pipeline handles HEAD cache hit and miss via uploadImageViaPresign', async () => {
    const assetId = '00000000-0000-0000-0000-000000000099';
    let headFound = true;
    const uploadedKeys: string[] = [];
    const pipeline = createPresignedYoupassImagePipeline(
      {
        uploadImageViaPresign: async (key) => {
          uploadedKeys.push(key);
          return { objectKey: key, publicUrl: `https://r2.writebuddy.io.vn/${key}` };
        },
      },
      'https://r2.writebuddy.io.vn',
      {
        fetchImpl: (async (_url: string | URL, init?: RequestInit) =>
          init?.method === 'HEAD' ? new Response('', { status: headFound ? 200 : 404 }) : new Response(new Uint8Array([1, 2, 3]), { status: 200 })
        ) as typeof fetch,
        execFileAsync: async (_file, args) => {
          await copyFile(args[0], args[args.length - 1]);
          return { stdout: '', stderr: '' };
        },
      },
    );

    const hit = await pipeline.processYoupassImage(`https://cms.youpass.vn/assets/${assetId}`);
    assert.deepEqual(hit, { assetId, cached: true, r2Url: `https://r2.writebuddy.io.vn/writing-questions/${assetId}.png` });
    assert.equal(uploadedKeys.length, 0);

    headFound = false;
    const miss = await pipeline.processYoupassImage(`https://cms.youpass.vn/assets/${assetId}`);
    assert.deepEqual(miss, { assetId, cached: false, r2Url: `https://r2.writebuddy.io.vn/writing-questions/${assetId}.png` });
    assert.deepEqual(uploadedKeys, [`writing-questions/${assetId}.png`]);
  });
});
