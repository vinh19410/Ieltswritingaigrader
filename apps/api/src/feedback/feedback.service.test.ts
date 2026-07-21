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
});
