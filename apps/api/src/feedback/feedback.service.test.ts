import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ObjectId } from 'mongodb';
import { FeedbackService } from './feedback.service';

describe('FeedbackService', () => {
  it('inserts feedback with server userId and createdAt only from allowlisted fields', async () => {
    const inserts: unknown[] = [];
    const db = {
      collection() {
        return {
          async insertOne(doc: Record<string, unknown>) {
            inserts.push(doc);
            return { insertedId: new ObjectId('507f1f77bcf86cd799439011') };
          },
        };
      },
    };

    const service = new FeedbackService(db as never);
    const result = await service.create('user-clerk-1', {
      type: 'bug',
      message: 'The grading overlay blocks the back button unexpectedly.',
      allowContact: true,
      context: {
        path: '/results',
        locale: 'vi',
        appVersion: '0.1.0',
      },
    });

    assert.equal(result.id, '507f1f77bcf86cd799439011');
    assert.equal(inserts.length, 1);
    const doc = inserts[0] as Record<string, unknown>;
    assert.equal(doc.userId, 'user-clerk-1');
    assert.equal(doc.type, 'bug');
    assert.equal(doc.message, 'The grading overlay blocks the back button unexpectedly.');
    assert.equal(doc.allowContact, true);
    assert.deepEqual(doc.context, {
      path: '/results',
      locale: 'vi',
      appVersion: '0.1.0',
    });
    assert.ok(doc.createdAt instanceof Date);
    assert.equal('essay' in doc, false);
    assert.equal('question' in doc, false);
  });

  it('strips query and hash from context.path', async () => {
    const inserts: unknown[] = [];
    const db = {
      collection() {
        return {
          async insertOne(doc: Record<string, unknown>) {
            inserts.push(doc);
            return { insertedId: new ObjectId() };
          },
        };
      },
    };

    const service = new FeedbackService(db as never);
    await service.create('user-3', {
      type: 'bug',
      message: 'Path must not retain sensitive query values ever.',
      context: { path: '/results?token=secret#panel' },
    });

    const doc = inserts[0] as { context: { path?: string } };
    assert.equal(doc.context.path, '/results');
  });

  it('defaults allowContact to false and drops empty context', async () => {
    const inserts: unknown[] = [];
    const db = {
      collection() {
        return {
          async insertOne(doc: Record<string, unknown>) {
            inserts.push(doc);
            return { insertedId: new ObjectId() };
          },
        };
      },
    };

    const service = new FeedbackService(db as never);
    await service.create('user-2', {
      type: 'other',
      message: 'General product note with enough characters.',
    });

    const doc = inserts[0] as Record<string, unknown>;
    assert.equal(doc.allowContact, false);
    assert.deepEqual(doc.context, {});
  });

  it('lists feedback for admin with pagination, sort, and id mapping', async () => {
    const now = new Date('2026-07-23T12:00:00.000Z');
    const earlier = new Date('2026-07-22T12:00:00.000Z');
    const rows = [
      {
        _id: new ObjectId('507f1f77bcf86cd799439011'),
        userId: 'user-1',
        type: 'bug' as const,
        message: 'Newest feedback item with enough length.',
        allowContact: true,
        context: { path: '/results' },
        createdAt: now,
      },
      {
        _id: new ObjectId('507f1f77bcf86cd799439012'),
        userId: 'user-2',
        type: 'other' as const,
        message: 'Older feedback item with enough length.',
        allowContact: false,
        context: {},
        createdAt: earlier,
      },
    ];

    let findSort: unknown;
    let findSkip: unknown;
    let findLimit: unknown;

    const db = {
      collection() {
        return {
          async countDocuments() {
            return rows.length;
          },
          find() {
            return {
              sort(spec: unknown) {
                findSort = spec;
                return this;
              },
              skip(n: number) {
                findSkip = n;
                return this;
              },
              limit(n: number) {
                findLimit = n;
                return this;
              },
              async toArray() {
                return rows;
              },
            };
          },
        };
      },
    };

    const service = new FeedbackService(db as never);
    const result = await service.listForAdmin(1, 20);

    assert.deepEqual(findSort, { createdAt: -1 });
    assert.equal(findSkip, 0);
    assert.equal(findLimit, 20);
    assert.equal(result.total, 2);
    assert.equal(result.page, 1);
    assert.equal(result.limit, 20);
    assert.equal(result.totalPages, 1);
    assert.equal(result.items[0]?.id, '507f1f77bcf86cd799439011');
    assert.equal(result.items[0]?.createdAt, '2026-07-23T12:00:00.000Z');
    assert.equal(result.items[0]?.context.path, '/results');
  });

  it('persists new allowlisted context keys and drops banned keys', async () => {
    const inserts: unknown[] = [];
    const db = {
      collection() {
        return {
          async insertOne(doc: Record<string, unknown>) {
            inserts.push(doc);
            return { insertedId: new ObjectId() };
          },
        };
      },
    };

    const service = new FeedbackService(db as never);
    await service.create('user-4', {
      type: 'bug',
      message: 'Persist screen and ids for admin traceability.',
      context: {
        path: '/results',
        locale: 'vi',
        appVersion: '0.2.0',
        screen: 'results',
        questionId: 'custom',
        submissionId: '507f1f77bcf86cd799439011',
        fullTestSessionId: 'ft-1',
        task1QuestionId: 'fallback-task1-housing',
        task2QuestionId: 'task2-id',
      },
    });

    const doc = inserts[0] as { context: Record<string, unknown> };
    assert.deepEqual(doc.context, {
      path: '/results',
      locale: 'vi',
      appVersion: '0.2.0',
      screen: 'results',
      questionId: 'custom',
      submissionId: '507f1f77bcf86cd799439011',
      fullTestSessionId: 'ft-1',
      task1QuestionId: 'fallback-task1-housing',
      task2QuestionId: 'task2-id',
    });
  });

  it('drops banned keys from context even when passed through type escape', async () => {
    const inserts: unknown[] = [];
    const db = {
      collection() {
        return {
          async insertOne(doc: Record<string, unknown>) {
            inserts.push(doc);
            return { insertedId: new ObjectId() };
          },
        };
      },
    };

    const service = new FeedbackService(db as never);
    await service.create('user-5', {
      type: 'other',
      message: 'Banned keys must not be persisted in context.',
      context: {
        path: '/tracking',
        questionTitle: 'secret',
        query: '?token=1',
      } as never,
    });

    const doc = inserts[0] as { context: Record<string, unknown> };
    assert.equal('questionTitle' in doc.context, false);
    assert.equal('query' in doc.context, false);
    assert.equal(doc.context.path, '/tracking');
  });

  it('clamps page/limit and returns empty totalPages for empty collection', async () => {
    const db = {
      collection() {
        return {
          async countDocuments() {
            return 0;
          },
          find() {
            return {
              sort() {
                return this;
              },
              skip() {
                return this;
              },
              limit() {
                return this;
              },
              async toArray() {
                return [];
              },
            };
          },
        };
      },
    };

    const service = new FeedbackService(db as never);
    const result = await service.listForAdmin(0, 999);

    assert.equal(result.page, 1);
    assert.equal(result.limit, 50);
    assert.equal(result.total, 0);
    assert.equal(result.totalPages, 0);
    assert.deepEqual(result.items, []);
  });
});
