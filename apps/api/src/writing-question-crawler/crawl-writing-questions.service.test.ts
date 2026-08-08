import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import type { ConfigService } from '@nestjs/config';
import type { MongoClient } from 'mongodb';
import { CrawlWritingQuestionsService } from './crawl-writing-questions.service';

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
    const writingTaskType = url.searchParams.get('writing_task_type');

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
