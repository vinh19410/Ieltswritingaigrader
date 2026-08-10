import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { ObjectId } from 'mongodb';
import { AdminWritingQuestionsService } from './admin-writing-questions.service';

interface FakeDoc {
  _id: ObjectId;
  [key: string]: unknown;
}

function baseCreateBody(overrides: Record<string, unknown> = {}) {
  return {
    task: 'task1' as const,
    type: 'bar chart' as const,
    title: 'Cinema visitors',
    prompt: 'The chart shows the number of visitors to a local cinema.',
    ...overrides,
  };
}

function createFakeDb(seed: FakeDoc[] = []) {
  const docs: FakeDoc[] = seed.map((doc) => ({ ...doc }));
  const calls = { updateMany: 0, findOneAndUpdate: 0, insertOne: 0 };

  function matches(doc: FakeDoc, filter: Record<string, unknown>): boolean {
    return Object.entries(filter).every(([key, condition]) => {
      const value = doc[key];
      if (condition instanceof ObjectId) {
        return value instanceof ObjectId && value.equals(condition);
      }
      if (condition !== null && typeof condition === 'object') {
        const cond = condition as Record<string, unknown>;
        if ('$in' in cond) {
          const list = cond.$in as ObjectId[];
          return value instanceof ObjectId && list.some((id) => id.equals(value));
        }
        if ('$ne' in cond) {
          return value !== cond.$ne;
        }
        if ('$regex' in cond) {
          const flags = cond.$options as string | undefined;
          return new RegExp(String(cond.$regex), flags).test(String(value ?? ''));
        }
        return false;
      }
      return value === condition;
    });
  }

  function findMatching(filter: Record<string, unknown>): FakeDoc[] {
    return docs.filter((doc) => matches(doc, filter));
  }

  function throwDuplicateKey(): never {
    const err = new Error('E11000 duplicate key error collection: writing_questions');
    (err as { code?: number }).code = 11000;
    throw err;
  }

  return {
    docs,
    calls,
    collection() {
      return {
        async insertOne(doc: FakeDoc) {
          calls.insertOne += 1;
          if (docs.some((d) => d.contentHash === doc.contentHash)) throwDuplicateKey();
          docs.push({ ...doc });
          return { insertedId: doc._id };
        },
        async findOne(filter: Record<string, unknown>) {
          const found = findMatching(filter)[0];
          return found ? { ...found } : null;
        },
        find(filter: Record<string, unknown>) {
          let results = findMatching(filter);
          const cursor = {
            sort(sortSpec: Record<string, 1 | -1>) {
              const [field, direction] = Object.entries(sortSpec)[0];
              results = [...results].sort((a, b) => {
                const av = (a[field] as Date).getTime();
                const bv = (b[field] as Date).getTime();
                return direction === 1 ? av - bv : bv - av;
              });
              return cursor;
            },
            skip(n: number) {
              results = results.slice(n);
              return cursor;
            },
            limit(n: number) {
              results = results.slice(0, n);
              return cursor;
            },
            async toArray() {
              return results.map((doc) => ({ ...doc }));
            },
          };
          return cursor;
        },
        async countDocuments(filter: Record<string, unknown>) {
          return findMatching(filter).length;
        },
        async findOneAndUpdate(
          filter: Record<string, unknown>,
          update: { $set: Record<string, unknown> },
        ) {
          calls.findOneAndUpdate += 1;
          const target = findMatching(filter)[0];
          if (!target) return null;
          const nextContentHash = update.$set.contentHash ?? target.contentHash;
          if (docs.some((d) => d !== target && d.contentHash === nextContentHash)) {
            throwDuplicateKey();
          }
          Object.assign(target, update.$set);
          return { ...target };
        },
        async updateMany(
          filter: Record<string, unknown>,
          update: { $set: Record<string, unknown> },
        ) {
          calls.updateMany += 1;
          const targets = findMatching(filter);
          for (const target of targets) Object.assign(target, update.$set);
          return { matchedCount: targets.length };
        },
      };
    },
  };
}

function makeService(seed: FakeDoc[] = []) {
  const db = createFakeDb(seed);
  return { db, service: new AdminWritingQuestionsService(db as never) };
}

describe('AdminWritingQuestionsService.create', () => {
  it('creates a draft question owned by admin with a computed content hash', async () => {
    const { service, db } = makeService();

    const created = await service.create(baseCreateBody());

    assert.equal(created.status, 'draft');
    assert.equal(created.sourceName, 'admin');
    assert.equal(db.docs.length, 1);
    assert.ok(typeof db.docs[0].contentHash === 'string' && (db.docs[0].contentHash as string).length > 0);
    assert.equal('rawPayload' in created, false);
  });

  it('rejects a second question with identical content as a conflict', async () => {
    const { service } = makeService();
    await service.create(baseCreateBody());

    await assert.rejects(
      () => service.create(baseCreateBody()),
      (err: unknown) => err instanceof ConflictException,
    );
  });
});

describe('AdminWritingQuestionsService.update', () => {
  it('recomputes the content hash when a hash-input field changes and the new content is unique', async () => {
    const { service, db } = makeService();
    const created = await service.create(baseCreateBody());
    const originalHash = db.docs[0].contentHash;

    const updated = await service.update(created.id, {
      prompt: 'The pie chart shows market share across five companies.',
    });

    assert.equal(updated.prompt, 'The pie chart shows market share across five companies.');
    assert.notEqual(db.docs[0].contentHash, originalHash);
  });

  it('rejects an update whose recomputed hash collides with another question', async () => {
    const { service } = makeService();
    const questionA = await service.create(baseCreateBody());
    const questionB = await service.create(
      baseCreateBody({ title: 'Other title', prompt: 'A distinct prompt about traffic patterns.' }),
    );

    await assert.rejects(
      () =>
        service.update(questionA.id, {
          title: 'Other title',
          prompt: 'A distinct prompt about traffic patterns.',
        }),
      (err: unknown) => err instanceof ConflictException,
    );
    assert.ok(questionB.id);
  });

  it('throws not found for a missing question', async () => {
    const { service } = makeService();

    await assert.rejects(
      () => service.update(new ObjectId().toHexString(), { title: 'New title' }),
      (err: unknown) => err instanceof NotFoundException,
    );
  });
});

describe('AdminWritingQuestionsService.list', () => {
  function seedThreeStatuses(): FakeDoc[] {
    const now = new Date();
    return (['draft', 'published', 'archived'] as const).map((status, index) => ({
      _id: new ObjectId(),
      task: 'task1',
      type: 'bar chart',
      title: `Question ${status}`,
      prompt: `Prompt ${status}`,
      tags: [],
      status,
      contentHash: `hash-${status}`,
      createdAt: new Date(now.getTime() + index),
      updatedAt: new Date(now.getTime() + index),
    }));
  }

  it('excludes archived questions by default', async () => {
    const { service } = makeService(seedThreeStatuses());

    const result = await service.list({ page: 1, limit: 20 });

    assert.equal(result.total, 2);
    assert.equal(result.items.some((item) => item.status === 'archived'), false);
  });

  it('returns archived questions when status=archived is requested', async () => {
    const { service } = makeService(seedThreeStatuses());

    const result = await service.list({ page: 1, limit: 20, status: 'archived' });

    assert.equal(result.total, 1);
    assert.equal(result.items[0]?.status, 'archived');
  });
});

describe('AdminWritingQuestionsService.bulkSetStatus', () => {
  it('updates every matching question in a single updateMany call', async () => {
    const { service, db } = makeService();
    const first = await service.create(baseCreateBody());
    const second = await service.create(baseCreateBody({ title: 'Second title', prompt: 'A second prompt about weather trends.' }));

    const result = await service.bulkSetStatus([first.id, second.id], 'published');

    assert.equal(result.matchedCount, 2);
    assert.equal(db.calls.updateMany, 1);
    assert.ok(db.docs.every((doc) => doc.status === 'published'));
  });

  it('ignores invalid ids without calling updateMany', async () => {
    const { service, db } = makeService();

    const result = await service.bulkSetStatus(['not-an-object-id'], 'published');

    assert.equal(result.matchedCount, 0);
    assert.equal(db.calls.updateMany, 0);
  });
});

describe('AdminWritingQuestionsService.archive', () => {
  it('soft-deletes by setting status to archived without touching the content hash', async () => {
    const { service, db } = makeService();
    const created = await service.create(baseCreateBody());
    const originalHash = db.docs[0].contentHash;

    const archived = await service.archive(created.id);

    assert.equal(archived.status, 'archived');
    assert.equal(db.docs[0].contentHash, originalHash);
  });
});
