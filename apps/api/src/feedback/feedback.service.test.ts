import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ObjectId } from 'mongodb';
import { NotFoundException } from '@nestjs/common';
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
    assert.equal(doc.status, 'pending');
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
    let countFilter: unknown;
    let findFilter: unknown;

    const db = {
      collection() {
        return {
          async countDocuments(filter: unknown) {
            countFilter = filter;
            return rows.length;
          },
          find(filter: unknown) {
            findFilter = filter;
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

    assert.deepEqual(countFilter, {});
    assert.deepEqual(findFilter, {});
    assert.deepEqual(findSort, { createdAt: -1 });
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
  it('applies shared pending filter to count and find, mapping legacy and null-status rows to pending', async () => {
    const now = new Date('2026-08-01T00:00:00.000Z');
    const rows = [
      {
        _id: new ObjectId('507f1f77bcf86cd799439011'),
        userId: 'user-1',
        type: 'bug' as const,
        message: 'Legacy row without status field.',
        allowContact: false,
        context: {},
        createdAt: now,
      },
      {
        _id: new ObjectId('507f1f77bcf86cd799439012'),
        userId: 'user-2',
        type: 'other' as const,
        message: 'Row with explicit null status.',
        allowContact: false,
        context: {},
        createdAt: now,
        status: null,
      },
    ];

    let countFilter: unknown;
    let findFilter: unknown;
    const db = {
      collection() {
        return {
          async countDocuments(filter: unknown) {
            countFilter = filter;
            return rows.length;
          },
          find(filter: unknown) {
            findFilter = filter;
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
                return rows;
              },
            };
          },
        };
      },
    };

    const service = new FeedbackService(db as never);
    const result = await service.listForAdmin(1, 20, 'pending');

    const expected = {
      $or: [{ status: 'pending' }, { status: { $exists: false } }, { status: null }],
    };
    assert.deepEqual(countFilter, expected);
    assert.deepEqual(findFilter, expected);
    assert.equal(result.items[0]?.status, 'pending');
    assert.equal(result.items[1]?.status, 'pending');
    assert.equal(result.items[0]?.processedAt, null);
  });

  it('applies exact processed filter to count and find and maps processed rows', async () => {
    const rows = [
      {
        _id: new ObjectId('507f1f77bcf86cd799439013'),
        userId: 'user-3',
        type: 'bug' as const,
        message: 'Already handled feedback item.',
        allowContact: true,
        context: {},
        createdAt: new Date('2026-08-01T00:00:00.000Z'),
        status: 'processed' as const,
        processedAt: new Date('2026-08-02T00:00:00.000Z'),
      },
    ];

    let countFilter: unknown;
    let findFilter: unknown;
    const db = {
      collection() {
        return {
          async countDocuments(filter: unknown) {
            countFilter = filter;
            return rows.length;
          },
          find(filter: unknown) {
            findFilter = filter;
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
                return rows;
              },
            };
          },
        };
      },
    };

    const service = new FeedbackService(db as never);
    const result = await service.listForAdmin(1, 20, 'processed');

    assert.deepEqual(countFilter, { status: 'processed' });
    assert.deepEqual(findFilter, { status: 'processed' });
    assert.equal(result.items[0]?.status, 'processed');
    assert.equal(result.items[0]?.processedAt, '2026-08-02T00:00:00.000Z');
  });

  it('setStatusForAdmin rejects invalid ids with 404 before touching the database', async () => {
    let findOneAndUpdateCalls = 0;
    const db = {
      collection() {
        return {
          async findOneAndUpdate() {
            findOneAndUpdateCalls += 1;
            return null;
          },
        };
      },
    };

    const service = new FeedbackService(db as never);
    await assert.rejects(
      () => service.setStatusForAdmin('not-an-object-id', 'processed'),
      NotFoundException,
    );
    assert.equal(findOneAndUpdateCalls, 0);
  });

  it('setStatusForAdmin filters by ObjectId, stamps processedAt, and returns the mapped item', async () => {
    const id = '507f1f77bcf86cd799439011';
    const row = {
      _id: new ObjectId(id),
      userId: 'user-1',
      type: 'bug' as const,
      message: 'Handled feedback item.',
      allowContact: false,
      context: {},
      createdAt: new Date('2026-08-01T00:00:00.000Z'),
      status: 'processed' as const,
      processedAt: new Date('2026-08-02T00:00:00.000Z'),
    };

    let filter: { _id?: unknown } | undefined;
    let update: { $set?: { status?: unknown; processedAt?: unknown } } | undefined;
    const db = {
      collection() {
        return {
          async findOneAndUpdate(f: { _id?: unknown }, u: { $set?: { status?: unknown; processedAt?: unknown } }) {
            filter = f;
            update = u;
            return row;
          },
        };
      },
    };

    const service = new FeedbackService(db as never);
    const result = await service.setStatusForAdmin(id, 'processed');

    assert.ok(filter?._id instanceof ObjectId);
    assert.equal(update?.$set?.status, 'processed');
    assert.ok(update?.$set?.processedAt instanceof Date);
    assert.equal(result.status, 'processed');
    assert.equal(result.processedAt, '2026-08-02T00:00:00.000Z');
  });

  it('setStatusForAdmin reverts to pending clearing processedAt and 404s on missing doc', async () => {
    const id = '507f1f77bcf86cd799439011';
    let update: { $set?: { status?: unknown; processedAt?: unknown } } | undefined;
    const db = {
      collection() {
        return {
          async findOneAndUpdate(_f: unknown, u: { $set?: { status?: unknown; processedAt?: unknown } }) {
            update = u;
            return null;
          },
        };
      },
    };

    const service = new FeedbackService(db as never);
    await assert.rejects(() => service.setStatusForAdmin(id, 'pending'), NotFoundException);
    assert.equal(update?.$set?.status, 'pending');
    assert.equal(update?.$set?.processedAt, null);
  });
});
