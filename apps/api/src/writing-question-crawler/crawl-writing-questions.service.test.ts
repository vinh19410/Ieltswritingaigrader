import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import type { ConfigService } from '@nestjs/config';
import type { MongoClient } from 'mongodb';
import { ConcurrentCrawlError, CrawlWritingQuestionsService } from './crawl-writing-questions.service';

// The service drives the real crawlYoupass() (Phase 1) and the real
// writing-question importer core against a fake MongoClient — stubbing
// global fetch (same technique as crawl-youpass.test.ts) is simpler and less
// brittle than module-mocking crawlYoupass, and it still exercises the full
// crawl -> guard -> import -> orphan-report -> writeRun pipeline end to end.

interface FakeYouPassItem {
  id: number;
  title: string;
  thumbnail: string | null;
  tags: { id: number; title: string; code: string }[];
  questions: { id: number; title: string; status: string }[];
}

function jsonResponse(body: unknown, status = 200, contentType = 'application/json') {
  return {
    ok: status < 400,
    status,
    headers: { get: () => contentType } as unknown as Headers,
    json: async () => body,
  };
}

function stubYoupassFetch(options: {
  task1Items?: FakeYouPassItem[];
  task2Items?: FakeYouPassItem[];
  blockTaskType?: '1' | '2';
}): () => void {
  const originalFetch = globalThis.fetch;

  globalThis.fetch = (async (input: string | URL) => {
    const url = new URL(String(input));
    // Public endpoint encodes filters as path segments:
    // .../list/{types}/{quiz_types}/{page}/{is_test}/{writing_task_type}/...
    const segments = url.pathname.split('/');
    const writingTaskType = segments[segments.indexOf('list') + 5];

    if (options.blockTaskType === writingTaskType) {
      return jsonResponse({}, 403, 'text/html');
    }

    const items = writingTaskType === '1' ? options.task1Items ?? [] : options.task2Items ?? [];
    return jsonResponse({
      code: 0,
      data: { total: items.length, page: 1, page_size: Math.max(items.length, 1), items },
    });
  }) as unknown as typeof fetch;

  return () => {
    globalThis.fetch = originalFetch;
  };
}

function validItem(id: number, promptTitle = `Prompt for ${id}`): FakeYouPassItem {
  return {
    id,
    title: `Item ${id}`,
    thumbnail: null,
    tags: [{ id: 1, title: 'Line Graph', code: 'LINE' }],
    questions: [{ id: 1, title: promptTitle, status: 'published' }],
  };
}

function invalidItem(id: number): FakeYouPassItem {
  // Empty question title -> empty prompt -> fails normalizeRequiredString.
  return { id, title: `Item ${id}`, thumbnail: null, tags: [], questions: [{ id: 1, title: '', status: 'published' }] };
}

// thumbnail set -> mapToImporterRecord builds imageUrl as
// https://cms.youpass.vn/assets/{thumbnail} -> enrichWithR2Images picks it up.
function itemWithYoupassImage(id: number, assetId: string): FakeYouPassItem {
  return {
    id,
    title: `Item ${id}`,
    thumbnail: assetId,
    tags: [{ id: 1, title: 'Line Graph', code: 'LINE' }],
    questions: [{ id: 1, title: `Prompt for ${id}`, status: 'published' }],
  };
}

function assetIdFor(id: number): string {
  return `00000000-0000-0000-0000-${String(id).padStart(12, '0')}`;
}

type FakeImagePipelineResult = { assetId: string; cached: boolean; r2Url: string } | null;

// Minimal ImagePipeline double: enrich-with-r2-images.ts only ever calls
// processYoupassImage, so the other methods just assert they're unreachable.
function fakeImagePipelineFactory(
  processYoupassImage: (sourceUrl: string) => Promise<FakeImagePipelineResult>,
) {
  return () => ({
    downloadImage: async () => {
      throw new Error('downloadImage should not be called directly by the service');
    },
    headR2: async () => {
      throw new Error('headR2 should not be called directly by the service');
    },
    removeWatermark: async () => {
      throw new Error('removeWatermark should not be called directly by the service');
    },
    uploadR2: async () => {
      throw new Error('uploadR2 should not be called directly by the service');
    },
    processYoupassImage,
  });
}

interface FakeStoredDoc {
  [key: string]: unknown;
}

function matchesFilter(doc: FakeStoredDoc, filter: Record<string, unknown>): boolean {
  return Object.entries(filter).every(([key, condition]) => {
    if (condition !== null && typeof condition === 'object' && '$in' in (condition as Record<string, unknown>)) {
      const list = (condition as { $in: unknown[] }).$in;
      return list.includes(doc[key]);
    }
    return doc[key] === condition;
  });
}

function createFakeMongoClient(seedWritingQuestions: FakeStoredDoc[] = []) {
  const stores = new Map<string, FakeStoredDoc[]>();
  stores.set('writing_questions', seedWritingQuestions.map((doc) => ({ ...doc })));
  stores.set('crawl_runs', []);

  function getStore(name: string): FakeStoredDoc[] {
    if (!stores.has(name)) stores.set(name, []);
    return stores.get(name) as FakeStoredDoc[];
  }

  const client = {
    db: () => ({
      collection: (name: string) => ({
        createIndex: async () => undefined,
        insertOne: async (doc: FakeStoredDoc) => {
          getStore(name).push({ ...doc });
          return { insertedId: 'fake-id' };
        },
        find: (filter: Record<string, unknown>) => ({
          toArray: async () => getStore(name).filter((doc) => matchesFilter(doc, filter)),
        }),
        bulkWrite: async (ops: Array<{ updateOne: { filter: { contentHash: string }; update: { $set: FakeStoredDoc; $setOnInsert: FakeStoredDoc } } }>) => {
          const store = getStore(name);
          let upsertedCount = 0;
          let matchedCount = 0;

          for (const op of ops) {
            const { filter, update } = op.updateOne;
            const existing = store.find((doc) => doc.contentHash === filter.contentHash);

            if (existing) {
              Object.assign(existing, update.$set);
              matchedCount += 1;
            } else {
              store.push({ ...update.$set, ...update.$setOnInsert });
              upsertedCount += 1;
            }
          }

          return { upsertedCount, matchedCount };
        },
      }),
    }),
  };

  return { client: client as unknown as MongoClient, stores };
}

function fakeConfigService(): ConfigService {
  const values: Record<string, unknown> = {
    'database.appName': 'test-app',
    'database.dbName': 'test_db',
    'database.uri': 'mongodb://localhost:27017/test_db',
    'database.serverSelectionTimeoutMs': 100,
  };

  return {
    get: (key: string) => values[key],
    getOrThrow: (key: string) => {
      if (!(key in values)) throw new Error(`Missing fake config key ${key}`);
      return values[key];
    },
  } as unknown as ConfigService;
}

// Throws once from `getOrThrow('database.dbName')` (used by buildImportConfig,
// called AFTER `this.running = true`), then behaves like the normal fake
// config on every subsequent call — models a transient config failure so we
// can prove the mutex is released even when the throw happens inside `try`
// but before the inner crawl/import try-catch (H1 regression test).
function fakeConfigServiceThrowingOnce(): ConfigService {
  const values: Record<string, unknown> = {
    'database.appName': 'test-app',
    'database.dbName': 'test_db',
    'database.uri': 'mongodb://localhost:27017/test_db',
    'database.serverSelectionTimeoutMs': 100,
  };
  let dbNameCalls = 0;

  return {
    get: (key: string) => values[key],
    getOrThrow: (key: string) => {
      if (key === 'database.dbName') {
        dbNameCalls += 1;
        if (dbNameCalls === 1) {
          throw new Error('Simulated transient config failure');
        }
      }
      if (!(key in values)) throw new Error(`Missing fake config key ${key}`);
      return values[key];
    },
  } as unknown as ConfigService;
}

let restoreFetch: (() => void) | undefined;

afterEach(() => {
  restoreFetch?.();
  restoreFetch = undefined;
});

describe('CrawlWritingQuestionsService.runCrawl', () => {
  it('inserts drafts, writes a success run, and reports no orphans when nothing drifted', async () => {
    restoreFetch = stubYoupassFetch({
      task1Items: [validItem(101)],
      task2Items: [validItem(202)],
    });
    const { client, stores } = createFakeMongoClient();
    const service = new CrawlWritingQuestionsService(client, fakeConfigService());

    const summary = await service.runCrawl({ apply: true, source: 'youpass-weekly' });

    assert.equal(summary.status, 'success');
    assert.equal(summary.read, 2);
    assert.equal(summary.inserted, 2);
    assert.equal(summary.updated, 0);
    assert.deepEqual(summary.orphanCandidates, []);
    assert.equal(stores.get('writing_questions')?.length, 2);
    assert.equal(stores.get('crawl_runs')?.length, 1);
    assert.equal(stores.get('crawl_runs')?.[0]?.status, 'success');
  });

  it('fails loud with a Cloudflare message and writes a failed run on HTTP 403', async () => {
    restoreFetch = stubYoupassFetch({ task1Items: [validItem(101)], blockTaskType: '1' });
    const { client, stores } = createFakeMongoClient();
    const service = new CrawlWritingQuestionsService(client, fakeConfigService());

    await assert.rejects(
      () => service.runCrawl({ apply: true, source: 'youpass-weekly' }),
      (error: unknown) => {
        assert.match((error as Error).message, /Cloudflare/);
        return true;
      },
    );

    assert.equal(stores.get('writing_questions')?.length, 0);
    const runs = stores.get('crawl_runs') ?? [];
    assert.equal(runs.length, 1);
    assert.equal(runs[0]?.status, 'failed');
    assert.match(String(runs[0]?.error), /Cloudflare/);
  });

  it('aborts without upserting when the crawl returns 0 records', async () => {
    restoreFetch = stubYoupassFetch({ task1Items: [], task2Items: [] });
    const { client, stores } = createFakeMongoClient();
    const service = new CrawlWritingQuestionsService(client, fakeConfigService());

    await assert.rejects(() => service.runCrawl({ apply: true, source: 'youpass-weekly' }));

    assert.equal(stores.get('writing_questions')?.length, 0);
    const runs = stores.get('crawl_runs') ?? [];
    assert.equal(runs.length, 1);
    assert.equal(runs[0]?.status, 'failed');
  });

  it('aborts without upserting when the invalid rate exceeds 20%', async () => {
    restoreFetch = stubYoupassFetch({
      task1Items: [validItem(101), invalidItem(102), invalidItem(103)],
      task2Items: [validItem(202), validItem(203)],
    });
    const { client, stores } = createFakeMongoClient();
    const service = new CrawlWritingQuestionsService(client, fakeConfigService());

    await assert.rejects(
      () => service.runCrawl({ apply: true, source: 'youpass-weekly' }),
      (error: unknown) => {
        assert.match((error as Error).message, /Invalid rate/);
        return true;
      },
    );

    assert.equal(stores.get('writing_questions')?.length, 0);
    const runs = stores.get('crawl_runs') ?? [];
    assert.equal(runs.length, 1);
    assert.equal(runs[0]?.status, 'failed');
  });

  it('reports an orphan candidate for a published question whose content drifted, without touching its status', async () => {
    const sourceUrl = 'https://youpass.vn/luyen-thi/ielts/writing/task-1/101';
    restoreFetch = stubYoupassFetch({ task1Items: [validItem(101, 'Updated prompt text.')] });
    const { client, stores } = createFakeMongoClient([
      {
        contentHash: 'seed-old-hash-unrelated-to-real-algorithm',
        sourceUrl,
        status: 'published',
        title: 'Old published title',
      },
    ]);
    const service = new CrawlWritingQuestionsService(client, fakeConfigService());

    const summary = await service.runCrawl({ apply: true, source: 'youpass-weekly' });

    assert.equal(summary.orphanCandidates.length, 1);
    assert.equal(summary.orphanCandidates[0]?.sourceUrl, sourceUrl);
    assert.equal(summary.orphanCandidates[0]?.publishedHash, 'seed-old-hash-unrelated-to-real-algorithm');
    assert.notEqual(summary.orphanCandidates[0]?.newHash, 'seed-old-hash-unrelated-to-real-algorithm');

    const docs = stores.get('writing_questions') ?? [];
    const publishedDoc = docs.find((doc) => doc.contentHash === 'seed-old-hash-unrelated-to-real-algorithm');
    assert.equal(publishedDoc?.status, 'published');
    assert.equal(docs.length, 2);
  });
});

describe('CrawlWritingQuestionsService concurrency guard', () => {
  it('rejects a second concurrent runCrawl with ConcurrentCrawlError and only imports once', async () => {
    restoreFetch = stubYoupassFetch({
      task1Items: [validItem(101)],
      task2Items: [validItem(202)],
    });
    const { client, stores } = createFakeMongoClient();
    const service = new CrawlWritingQuestionsService(client, fakeConfigService());

    // Both calls fire back-to-back with no await in between: the guard check
    // (`if (this.running) throw`) runs synchronously before the first `await`
    // inside runCrawl, so the second call is guaranteed to observe
    // `running === true` set by the first call.
    const firstRun = service.runCrawl({ apply: true, source: 'admin-manual' });
    const secondRun = service.runCrawl({ apply: true, source: 'admin-manual' });

    const [firstResult, secondResult] = await Promise.allSettled([firstRun, secondRun]);

    assert.equal(firstResult.status, 'fulfilled');
    assert.equal(secondResult.status, 'rejected');
    if (secondResult.status === 'rejected') {
      assert.ok(secondResult.reason instanceof ConcurrentCrawlError);
    }
    // Only the winning run imported: exactly the 2 records from that single
    // crawl were upserted (no duplicate import attempt from the rejected call).
    assert.equal(stores.get('writing_questions')?.length, 2);
  });

  it('does not write a crawl_runs record for the rejected concurrent call', async () => {
    restoreFetch = stubYoupassFetch({
      task1Items: [validItem(101)],
      task2Items: [validItem(202)],
    });
    const { client, stores } = createFakeMongoClient();
    const service = new CrawlWritingQuestionsService(client, fakeConfigService());

    const firstRun = service.runCrawl({ apply: true, source: 'admin-manual' });
    const secondRun = service.runCrawl({ apply: true, source: 'admin-manual' });

    await Promise.allSettled([firstRun, secondRun]);

    // Exactly one crawl_runs record (from the winning run); the rejected
    // call must not add a `failed` record for "already in progress".
    const runs = stores.get('crawl_runs') ?? [];
    assert.equal(runs.length, 1);
    assert.equal(runs[0]?.status, 'success');
  });

  it('carries triggeredBy through the success summary', async () => {
    restoreFetch = stubYoupassFetch({
      task1Items: [validItem(101)],
      task2Items: [validItem(202)],
    });
    const { client, stores } = createFakeMongoClient();
    const service = new CrawlWritingQuestionsService(client, fakeConfigService());

    const summary = await service.runCrawl({
      apply: true,
      source: 'admin-manual',
      triggeredBy: 'user_123',
    });

    assert.equal(summary.triggeredBy, 'user_123');
    const runs = stores.get('crawl_runs') ?? [];
    assert.equal(runs[0]?.triggeredBy, 'user_123');
  });

  it('carries triggeredBy through the failed summary', async () => {
    restoreFetch = stubYoupassFetch({ task1Items: [validItem(101)], blockTaskType: '1' });
    const { client, stores } = createFakeMongoClient();
    const service = new CrawlWritingQuestionsService(client, fakeConfigService());

    await assert.rejects(() =>
      service.runCrawl({ apply: true, source: 'admin-manual', triggeredBy: 'user_456' }),
    );

    const runs = stores.get('crawl_runs') ?? [];
    assert.equal(runs.length, 1);
    assert.equal(runs[0]?.status, 'failed');
    assert.equal(runs[0]?.triggeredBy, 'user_456');
  });

  it('releases the mutex when buildImportConfig throws, so the next runCrawl still runs', async () => {
    restoreFetch = stubYoupassFetch({
      task1Items: [validItem(101)],
      task2Items: [validItem(202)],
    });
    const { client, stores } = createFakeMongoClient();
    const service = new CrawlWritingQuestionsService(client, fakeConfigServiceThrowingOnce());

    await assert.rejects(
      () => service.runCrawl({ apply: true, source: 'admin-manual' }),
      /Simulated transient config failure/,
    );
    assert.equal(service.isRunning, false);

    // If the mutex had leaked (H1 regression), this second call would reject
    // with ConcurrentCrawlError instead of actually running.
    const summary = await service.runCrawl({ apply: true, source: 'admin-manual' });
    assert.equal(summary.status, 'success');
    assert.equal(stores.get('writing_questions')?.length, 2);
  });
});

describe('CrawlWritingQuestionsService image pipeline integration', () => {
  it('rewrites YouPass imageUrl to the R2 URL, sets sourceImageUrl, and persists imageStats', async () => {
    const assetId = assetIdFor(1);
    restoreFetch = stubYoupassFetch({
      task1Items: [itemWithYoupassImage(101, assetId)],
      task2Items: [validItem(202)],
    });
    const { client, stores } = createFakeMongoClient();
    const imagePipelineFactory = fakeImagePipelineFactory(async () => ({
      assetId,
      cached: false,
      r2Url: `https://cdn.example.com/writing-questions/${assetId}.png`,
    }));
    const service = new CrawlWritingQuestionsService(
      client,
      fakeConfigService(),
      imagePipelineFactory,
    );

    const summary = await service.runCrawl({ apply: true, source: 'youpass-weekly' });

    assert.equal(summary.status, 'success');
    assert.deepEqual(summary.imageStats, {
      attempted: 1,
      processed: 1,
      failures: 0,
      skippedExisting: 0,
    });

    const docs = stores.get('writing_questions') ?? [];
    const migratedDoc = docs.find((doc) => doc.sourceImageUrl !== undefined);
    assert.equal(migratedDoc?.imageUrl, `https://cdn.example.com/writing-questions/${assetId}.png`);
    assert.equal(migratedDoc?.sourceImageUrl, `https://cms.youpass.vn/assets/${assetId}`);

    const runs = stores.get('crawl_runs') ?? [];
    assert.deepEqual(runs[0]?.imageStats, {
      attempted: 1,
      processed: 1,
      failures: 0,
      skippedExisting: 0,
    });
  });

  it('keeps the YouPass URL as a per-record fallback when the pipeline fails for that record', async () => {
    const assetId = assetIdFor(2);
    restoreFetch = stubYoupassFetch({
      task1Items: [itemWithYoupassImage(101, assetId)],
      task2Items: [validItem(202)],
    });
    const { client, stores } = createFakeMongoClient();
    const imagePipelineFactory = fakeImagePipelineFactory(async () => null);
    const service = new CrawlWritingQuestionsService(
      client,
      fakeConfigService(),
      imagePipelineFactory,
    );

    const summary = await service.runCrawl({ apply: true, source: 'youpass-weekly' });

    // Below the guard's minimum real-sample size (5) -> no abort, run still
    // succeeds with the single failed image falling back to its YouPass URL.
    assert.equal(summary.status, 'success');
    const docs = stores.get('writing_questions') ?? [];
    const doc = docs.find((d) => d.sourceUrl === 'https://youpass.vn/luyen-thi/ielts/writing/task-1/101');
    assert.equal(doc?.imageUrl, `https://cms.youpass.vn/assets/${assetId}`);
    assert.equal(doc?.sourceImageUrl, undefined);
  });

  it('aborts before the Mongo upsert when the image failure rate exceeds 30% (systemic guard)', async () => {
    const items = Array.from({ length: 6 }, (_, i) => itemWithYoupassImage(i + 1, assetIdFor(i + 1)));
    restoreFetch = stubYoupassFetch({ task1Items: items, task2Items: [validItem(202)] });
    const { client, stores } = createFakeMongoClient();
    // All 6 real (non-cached) attempts fail -> 6/6 = 100% > 30%, and 6 >= the
    // guard's minimum real-sample size of 5.
    const imagePipelineFactory = fakeImagePipelineFactory(async () => null);
    const service = new CrawlWritingQuestionsService(
      client,
      fakeConfigService(),
      imagePipelineFactory,
    );

    await assert.rejects(
      () => service.runCrawl({ apply: true, source: 'youpass-weekly' }),
      /30%/,
    );

    assert.equal(stores.get('writing_questions')?.length, 0);
    const runs = stores.get('crawl_runs') ?? [];
    assert.equal(runs.length, 1);
    assert.equal(runs[0]?.status, 'failed');
    assert.deepEqual(runs[0]?.imageStats, {
      attempted: 6,
      processed: 0,
      failures: 6,
      skippedExisting: 0,
    });
  });

  it('never invokes the image pipeline factory when no record has a YouPass image (lazy R2 config)', async () => {
    restoreFetch = stubYoupassFetch({
      task1Items: [validItem(101)],
      task2Items: [validItem(202)],
    });
    const { client, stores } = createFakeMongoClient();
    let factoryInvoked = false;
    const service = new CrawlWritingQuestionsService(client, fakeConfigService(), () => {
      factoryInvoked = true;
      throw new Error('should not be constructed when there is no YouPass image to process');
    });

    const summary = await service.runCrawl({ apply: true, source: 'youpass-weekly' });

    assert.equal(summary.status, 'success');
    assert.equal(factoryInvoked, false);
    assert.equal(stores.get('writing_questions')?.length, 2);
  });
});
