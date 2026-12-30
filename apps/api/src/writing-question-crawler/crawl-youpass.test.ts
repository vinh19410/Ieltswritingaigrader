import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import {
  crawlYoupass,
  setYoupassRetryDelaysMsForTesting,
  YoupassSourceBlockedError,
  youpassTask1Config,
  youpassTask2Config,
} from './crawl-youpass';

interface FakeYouPassItem {
  id: number;
  title: string;
  thumbnail: string | null;
  tags: { id: number; title: string; code: string }[];
  questions: { id: number; title: string; status: string }[];
}

function jsonHeaders(): Headers {
  return { get: () => 'application/json' } as unknown as Headers;
}

function stubFetchOnce(items: FakeYouPassItem[]): void {
  const originalFetch = globalThis.fetch;
  const response = {
    code: 0,
    data: {
      total: items.length,
      page: 1,
      page_size: items.length,
      items,
    },
  };

  globalThis.fetch = (async () => ({
    ok: true,
    status: 200,
    headers: jsonHeaders(),
    json: async () => response,
  })) as unknown as typeof fetch;

  activeRestore = () => {
    globalThis.fetch = originalFetch;
  };
}

// Stubs a sequence of fetch responses (one per call); useful for exercising
// retry/backoff and fail-loud paths that need per-attempt control.
function stubFetchSequence(
  responses: Array<
    | { ok: boolean; status: number; contentType?: string; json?: unknown; unparseableJson?: boolean }
    | { networkError: true }
  >,
): { calls: number } {
  const originalFetch = globalThis.fetch;
  const callTracker = { calls: 0 };

  globalThis.fetch = (async () => {
    const next = responses[Math.min(callTracker.calls, responses.length - 1)];
    callTracker.calls += 1;

    if ('networkError' in next) {
      throw new Error('network error');
    }

    return {
      ok: next.ok,
      status: next.status,
      headers: { get: () => next.contentType ?? 'application/json' } as unknown as Headers,
      json: async () => {
        if (next.unparseableJson) throw new SyntaxError('Unexpected end of JSON input');
        return next.json;
      },
    };
  }) as unknown as typeof fetch;

  activeRestore = () => {
    globalThis.fetch = originalFetch;
  };

  return callTracker;
}

let activeRestore: (() => void) | undefined;

afterEach(() => {
  activeRestore?.();
  activeRestore = undefined;
  setYoupassRetryDelaysMsForTesting([0, 0, 0]);
});

describe('crawlYoupass', () => {
  it('maps task1 records with chart-type extractType and no topic field', async () => {
    stubFetchOnce([
      {
        id: 101,
        title: '[YouPass Collect] - Library visits chart',
        thumbnail: 'thumb-1.png',
        tags: [{ id: 1, title: 'Line Graph', code: 'LINE' }],
        questions: [{ id: 1, title: 'The chart shows weekly library visits.', status: 'published' }],
      },
    ]);

    const records = await crawlYoupass(youpassTask1Config);

    assert.equal(records.length, 1);
    const [record] = records;
    assert.equal(record.title, 'Library visits chart');
    assert.equal(record.prompt, 'The chart shows weekly library visits.');
    assert.equal(record.type, 'line graph');
    assert.equal(record.task, 'task1');
    assert.equal(record.imageUrl, 'https://cms.youpass.vn/assets/thumb-1.png');
    assert.equal(record.sourceUrl, 'https://youpass.vn/luyen-thi/ielts/writing/task-1/101');
    assert.deepEqual(record.tags, ['Line Graph']);
    assert.equal(record.topic, undefined);
  });

  it('maps task2 records with essay-type extractType and a topic field and drops thumbnails', async () => {
    stubFetchOnce([
      {
        id: 202,
        title: '[YouPass Collect] - Remote work discussion',
        thumbnail: 'task2-stock-photo.png',
        tags: [
          { id: 1, title: 'Discussion', code: 'DISSCUSSION' },
          { id: 2, title: 'Education', code: 'EDUCATION' },
        ],
        questions: [{ id: 1, title: 'Some people prefer remote work. Discuss both views.', status: 'published' }],
      },
    ]);

    const records = await crawlYoupass(youpassTask2Config);

    assert.equal(records.length, 1);
    const [record] = records;
    assert.equal(record.title, 'Remote work discussion');
    assert.equal(record.type, 'discussion');
    assert.equal(record.topic, 'education');
    assert.equal(record.task, 'task2');
    assert.equal(record.imageUrl, undefined);
    assert.equal(record.sourceUrl, 'https://youpass.vn/luyen-thi/ielts/writing/task-2/202');
  });

  it('strips every leading [..] metadata prefix from the title', async () => {
    stubFetchOnce([
      {
        id: 606,
        title: '[IELTS INSIGHTS JUL 26] - Layout changes of a college café',
        thumbnail: null,
        tags: [],
        questions: [{ id: 1, title: 'Prompt text.', status: 'published' }],
      },
    ]);

    const [record] = await crawlYoupass(youpassTask1Config);

    assert.equal(record.title, 'Layout changes of a college café');
  });

  it('falls back to "unknown" when no tag matches the type map', async () => {
    stubFetchOnce([
      {
        id: 303,
        title: 'Untagged item',
        thumbnail: null,
        tags: [{ id: 1, title: 'Random', code: 'RANDOM-CODE' }],
        questions: [{ id: 1, title: 'Prompt text.', status: 'published' }],
      },
    ]);

    const records = await crawlYoupass(youpassTask1Config);

    assert.equal(records[0].type, 'unknown');
  });

  it('normalizes task field to task1/task2 literals (not "Task 1"/"Task 2")', async () => {
    stubFetchOnce([
      {
        id: 404,
        title: 'Some item',
        thumbnail: null,
        tags: [],
        questions: [{ id: 1, title: 'Prompt text.', status: 'published' }],
      },
    ]);

    const task1Records = await crawlYoupass(youpassTask1Config);
    assert.equal(task1Records[0].task, 'task1');

    stubFetchOnce([
      {
        id: 405,
        title: 'Some item',
        thumbnail: null,
        tags: [],
        questions: [{ id: 1, title: 'Prompt text.', status: 'published' }],
      },
    ]);

    const task2Records = await crawlYoupass(youpassTask2Config);
    assert.equal(task2Records[0].task, 'task2');
  });

  it('retries a transient failure with backoff before succeeding', async () => {
    setYoupassRetryDelaysMsForTesting([0, 0, 0]);
    const successResponse = {
      code: 0,
      data: {
        total: 1,
        page: 1,
        page_size: 1,
        items: [
          {
            id: 501,
            title: 'Some item',
            thumbnail: null,
            tags: [],
            questions: [{ id: 1, title: 'Prompt text.', status: 'published' }],
          },
        ],
      },
    };
    const tracker = stubFetchSequence([
      { networkError: true },
      { networkError: true },
      { ok: true, status: 200, json: successResponse },
    ]);

    const records = await crawlYoupass(youpassTask1Config);

    assert.equal(records.length, 1);
    assert.equal(tracker.calls, 3);
  });

  it('throws after exhausting the retry budget on persistent transient failures', async () => {
    setYoupassRetryDelaysMsForTesting([0, 0, 0]);
    const tracker = stubFetchSequence([
      { networkError: true },
      { networkError: true },
      { networkError: true },
      { networkError: true },
    ]);

    await assert.rejects(() => crawlYoupass(youpassTask1Config), /network error/);
    assert.equal(tracker.calls, 4);
  });

  it('fails loud on HTTP 403 without retrying (Cloudflare block)', async () => {
    setYoupassRetryDelaysMsForTesting([0, 0, 0]);
    const tracker = stubFetchSequence([{ ok: false, status: 403, json: {} }]);

    await assert.rejects(
      () => crawlYoupass(youpassTask1Config),
      (error: unknown) => {
        assert.ok(error instanceof YoupassSourceBlockedError);
        assert.match((error as Error).message, /Cloudflare/);
        return true;
      },
    );
    assert.equal(tracker.calls, 1);
  });

  it('fails loud on a non-JSON response without retrying (Cloudflare challenge page)', async () => {
    setYoupassRetryDelaysMsForTesting([0, 0, 0]);
    const tracker = stubFetchSequence([
      { ok: true, status: 200, contentType: 'text/html', json: '<html>challenge</html>' },
    ]);

    await assert.rejects(
      () => crawlYoupass(youpassTask1Config),
      (error: unknown) => {
        assert.ok(error instanceof YoupassSourceBlockedError);
        assert.match((error as Error).message, /Cloudflare/);
        return true;
      },
    );
    assert.equal(tracker.calls, 1);
  });

  it('fails loud when the body claims JSON content-type but cannot be parsed', async () => {
    setYoupassRetryDelaysMsForTesting([0, 0, 0]);
    const tracker = stubFetchSequence([
      { ok: true, status: 200, contentType: 'application/json', unparseableJson: true },
    ]);

    await assert.rejects(
      () => crawlYoupass(youpassTask1Config),
      (error: unknown) => {
        assert.ok(error instanceof YoupassSourceBlockedError);
        assert.match((error as Error).message, /Cloudflare/);
        return true;
      },
    );
    assert.equal(tracker.calls, 1);
  });
});
