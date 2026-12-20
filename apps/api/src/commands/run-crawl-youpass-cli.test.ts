import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { InternalCrawlRunCreate } from '@writebuddy/contracts';
import {
  createInternalApiClient,
  resolveInternalApiConfig,
  sanitizeInternalActor,
  type InternalApiClient,
} from './internal-api-client';
import { runCrawlYoupassCli } from './run-crawl-youpass-cli';
import type { ImporterRecord } from '../writing-question-crawler/crawl-youpass';
import type { ImagePipeline } from '../writing-question-crawler/image-watermark-pipeline';

const ACTOR_RE = /^[A-Za-z0-9._:@/-]{1,128}$/;
const jsonRes = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

describe('runCrawlYoupassCli & InternalApiClient hardening', () => {
  it('sanitizes actor with spaces, special chars, and length > 128', async () => {
    const longActor = `cli:crawl-youpass:Tran Huu Vinh (UI)! 🚀 ${'x'.repeat(160)}`;
    const sanitized = sanitizeInternalActor(longActor);
    assert.equal(sanitized.length, 128);
    assert.match(sanitized, ACTOR_RE);
    assert.ok(!sanitized.includes(' '));

    const cfg = resolveInternalApiConfig(
      (k) => ({ INTERNAL_API_BASE_URL: 'https://api.writebuddy.io.vn', INTERNAL_SERVICE_TOKEN: 'tok' })[k],
      'cli:crawl-youpass:Tran Huu Vinh',
    );
    assert.ok(cfg);
    assert.equal(cfg.actor, 'cli:crawl-youpass:Tran-Huu-Vinh');

    let sentActor = '';
    const client = createInternalApiClient({
      baseUrl: 'https://api.writebuddy.io.vn',
      serviceToken: 'tok',
      actor: 'gh actions: manual run (v2)!',
      fetchImpl: (async (_u: string | URL, init?: RequestInit) => {
        sentActor = ((init?.headers ?? {}) as Record<string, string>)['x-actor'];
        return jsonRes({ existingHashes: [] });
      }) as typeof fetch,
    });
    await client.lookupExistingContentHashes(['h1']);
    assert.match(sentActor, ACTOR_RE);
  });

  it('redacts presigned URL query string / X-Amz-Signature on R2 PUT network error', async () => {
    const signedUrl =
      'https://acct.r2.cloudflarestorage.com/bucket/writing-questions/img.png?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Signature=SECRET_SIG_999';
    const client = createInternalApiClient({
      baseUrl: 'https://api.writebuddy.io.vn',
      serviceToken: 'tok',
      actor: 'cli:test',
      fetchImpl: (async (input: string | URL) => {
        if (String(input).endsWith('/internal/uploads/presign')) {
          return jsonRes({
            uploadUrl: signedUrl,
            objectKey: 'writing-questions/img.png',
            expiresAt: '2026-12-20T00:05:00.000Z',
          });
        }
        throw new TypeError(`fetch failed for ${signedUrl}`);
      }) as typeof fetch,
    });

    await assert.rejects(
      () => client.uploadImageViaPresign('writing-questions/img.png', Buffer.from([1, 2, 3])),
      (err: unknown) => {
        const msg = (err as Error).message;
        assert.ok(msg.includes('writing-questions/img.png'));
        assert.ok(!msg.includes('X-Amz-Signature'));
        assert.ok(!msg.includes('SECRET_SIG_999'));
        assert.ok(!msg.includes('?'));
        return true;
      },
    );
  });

  it('chunks lookupExistingContentHashes & findOrphanCandidates (> 500) and calls mutateQuestionSurface', async () => {
    const calls: Array<{ url: string; body: Record<string, unknown> }> = [];
    const client = createInternalApiClient({
      baseUrl: 'https://api.writebuddy.io.vn',
      serviceToken: 'tok',
      actor: 'cli:test',
      fetchImpl: (async (input: string | URL, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
        calls.push({ url: String(input), body });
        if (String(input).endsWith('/lookup-hashes')) {
          const list = body.contentHashes as string[];
          return jsonRes({ existingHashes: [list[0]] });
        }
        if (String(input).endsWith('/orphan-candidates')) {
          const recs = body.records as Array<{ sourceUrl: string; contentHash: string }>;
          return jsonRes({ orphanCandidates: [{ sourceUrl: recs[0].sourceUrl, publishedHash: 'old', newHash: recs[0].contentHash }] });
        }
        return jsonRes({ applied: true, action: 'upsert' });
      }) as typeof fetch,
    });

    const hashes = Array.from({ length: 501 }, (_, i) => `h_${i}`);
    const found = await client.lookupExistingContentHashes(hashes);
    assert.deepEqual([...found].sort(), ['h_0', 'h_500']);
    assert.equal((calls[0].body.contentHashes as string[]).length, 500);
    assert.equal((calls[1].body.contentHashes as string[]).length, 1);

    const records = Array.from({ length: 501 }, (_, i) => ({ sourceUrl: `https://youpass.vn/q/${i}`, contentHash: `nh_${i}` }));
    const orphans = await client.findOrphanCandidates(records);
    assert.equal(orphans.length, 2);
    assert.equal((calls[2].body.records as unknown[]).length, 500);
    assert.equal((calls[3].body.records as unknown[]).length, 1);

    const surfaceRes = await client.mutateQuestionSurface('q/1', {
      action: 'upsert',
      surfaceType: 'writing_guide',
      version: 'v1',
      sourceHash: 'sh1',
      generatedAt: '2026-12-20T00:00:00.000Z',
      payload: { ok: true },
    });
    assert.deepEqual(surfaceRes, { applied: true, action: 'upsert' });
    assert.ok(calls[4].url.endsWith('/internal/writing-questions/q%2F1/surfaces'));
  });

  it('aborts and records status=failed when crawl returns 0 records or throws', async () => {
    const recorded: Array<{ status: string; stats: Record<string, unknown> }> = [];
    const mockClient = {
      createCrawlRun: async (payload: InternalCrawlRunCreate) => {
        recorded.push({ status: payload.status, stats: payload.stats });
        return { id: 'run_fail', idempotencyKey: 'k1', status: payload.status, deduplicated: false };
      },
    } as unknown as InternalApiClient;

    await assert.rejects(
      () => runCrawlYoupassCli({ CRAWL_TRIGGERED_BY: 'manual user' }, { crawlTask: async () => [], createApiClient: () => mockClient }),
      /0 records/,
    );
    assert.equal(recorded[0].status, 'failed');
    assert.match(String(recorded[0].stats.error), /0 records/);

    await assert.rejects(
      () =>
        runCrawlYoupassCli(
          { CRAWL_TRIGGERED_BY: 'ci user' },
          {
            crawlTask: async () => {
              throw new Error('upstream 502');
            },
            createApiClient: () => mockClient,
          },
        ),
      /upstream 502/,
    );
    assert.equal(recorded[1].status, 'failed');
    assert.equal(recorded[1].stats.error, 'upstream 502');
  });

  it('respects CRAWL_APPLY=false dry-run mode without calling batchUpsert', async () => {
    let batchCalled = false;
    let crawlRunStatus = '';
    const mockClient: InternalApiClient = {
      batchUpsertWritingQuestions: async () => {
        batchCalled = true;
        return { inserted: 0, updated: 0, ids: [] };
      },
      lookupExistingContentHashes: async () => new Set(),
      findOrphanCandidates: async () => [],
      createCrawlRun: async (payload, key) => {
        crawlRunStatus = payload.status;
        return { id: 'run_dry', idempotencyKey: key, status: payload.status, deduplicated: false };
      },
      presignUpload: async () => { throw new Error('unused'); },
      uploadImageViaPresign: async () => { throw new Error('unused'); },
      mutateQuestionSurface: async () => ({}),
    };
    const sampleTask2: ImporterRecord = {
      title: 'Sample Essay Prompt',
      prompt: 'Some people think cities should expand parks.',
      task: 'task2',
      type: 'discussion',
      tags: ['environment'],
      sourceUrl: 'https://youpass.vn/q/99',
    };

    const summary = await runCrawlYoupassCli(
      { CRAWL_APPLY: 'false', CRAWL_TRIGGERED_BY: 'Tran Huu Vinh' },
      {
        crawlTask: async (cfg) => (cfg.task === 'task2' ? [sampleTask2] : []),
        createApiClient: () => mockClient,
        createImagePipeline: () =>
          ({ processYoupassImage: async () => ({ assetId: 'a', cached: true, r2Url: '' }) }) as unknown as ImagePipeline,
      },
    );
    assert.equal(batchCalled, false);
    assert.equal(crawlRunStatus, 'success');
    assert.equal(summary.status, 'success');
    assert.equal(summary.read, 1);
    assert.equal(summary.inserted, 0);
  });
});
