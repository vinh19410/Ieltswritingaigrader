import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { MongoClient } from 'mongodb';
import { findOrphanCandidates } from './find-orphan-candidates';
import type { HashedWritingQuestionRecord } from '../writing-question-importer/writing-question-import-schema';

interface FakePublishedDoc {
  sourceUrl: string;
  contentHash: string;
  status: string;
}

const config = {
  appName: 'test',
  collectionName: 'writing_questions_test',
  dbName: 'test_db',
  mongoUri: 'mongodb://localhost:27017/test_db',
  serverSelectionTimeoutMs: 100,
};

function fakeClient(publishedDocs: FakePublishedDoc[]): MongoClient {
  return {
    db: () => ({
      collection: () => ({
        find: (filter: { sourceUrl: { $in: string[] }; status: string }) => ({
          toArray: async () =>
            publishedDocs
              .filter((doc) => doc.status === filter.status && filter.sourceUrl.$in.includes(doc.sourceUrl))
              .map((doc) => ({ sourceUrl: doc.sourceUrl, contentHash: doc.contentHash })),
        }),
      }),
    }),
  } as unknown as MongoClient;
}

function hashedRecord(overrides: Partial<HashedWritingQuestionRecord> = {}): HashedWritingQuestionRecord {
  return {
    contentHash: 'new-hash',
    prompt: 'Prompt text.',
    rawPayload: {},
    sourceName: 'youpass',
    status: 'draft',
    tags: [],
    task: 'task1',
    title: 'Title',
    type: 'bar chart',
    ...overrides,
  };
}

describe('findOrphanCandidates', () => {
  it('reports a published question whose sourceUrl matches but contentHash differs', async () => {
    const client = fakeClient([
      { sourceUrl: 'https://youpass.vn/luyen-thi/ielts/writing/task-1/101', contentHash: 'old-hash', status: 'published' },
    ]);
    const records = [
      hashedRecord({ sourceUrl: 'https://youpass.vn/luyen-thi/ielts/writing/task-1/101', contentHash: 'new-hash' }),
    ];

    const orphanCandidates = await findOrphanCandidates(client, config, records);

    assert.deepEqual(orphanCandidates, [
      {
        sourceUrl: 'https://youpass.vn/luyen-thi/ielts/writing/task-1/101',
        publishedHash: 'old-hash',
        newHash: 'new-hash',
      },
    ]);
  });

  it('does not report a pair when the published hash matches (no drift)', async () => {
    const client = fakeClient([
      { sourceUrl: 'https://youpass.vn/luyen-thi/ielts/writing/task-1/101', contentHash: 'same-hash', status: 'published' },
    ]);
    const records = [
      hashedRecord({ sourceUrl: 'https://youpass.vn/luyen-thi/ielts/writing/task-1/101', contentHash: 'same-hash' }),
    ];

    const orphanCandidates = await findOrphanCandidates(client, config, records);

    assert.deepEqual(orphanCandidates, []);
  });

  it('ignores drafts/archived questions sharing the sourceUrl', async () => {
    const client = fakeClient([
      { sourceUrl: 'https://youpass.vn/luyen-thi/ielts/writing/task-1/101', contentHash: 'old-hash', status: 'draft' },
    ]);
    const records = [
      hashedRecord({ sourceUrl: 'https://youpass.vn/luyen-thi/ielts/writing/task-1/101', contentHash: 'new-hash' }),
    ];

    const orphanCandidates = await findOrphanCandidates(client, config, records);

    assert.deepEqual(orphanCandidates, []);
  });

  it('returns an empty array without querying when no record has a sourceUrl', async () => {
    let queried = false;
    const client = {
      db: () => ({
        collection: () => ({
          find: () => {
            queried = true;
            return { toArray: async () => [] };
          },
        }),
      }),
    } as unknown as MongoClient;

    const orphanCandidates = await findOrphanCandidates(client, config, [hashedRecord({ sourceUrl: undefined })]);

    assert.deepEqual(orphanCandidates, []);
    assert.equal(queried, false);
  });
});
