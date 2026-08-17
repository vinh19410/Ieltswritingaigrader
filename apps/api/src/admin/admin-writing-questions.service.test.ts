import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { ObjectId } from 'mongodb';
import { IELTS_WRITING_FRAMEWORK_VERSION } from '../ielts-writing-framework/ielts-writing-framework';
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

function createFakeDb(seed: FakeDoc[] = [], essaysSeed: FakeDoc[] = []) {
  const stores: Record<string, FakeDoc[]> = {
    writing_questions: seed.map((doc) => ({ ...doc })),
    essays: essaysSeed.map((doc) => ({ ...doc })),
  };
  const calls = { updateMany: 0, findOneAndUpdate: 0, insertOne: 0, aggregate: 0 };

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

  function findMatching(docs: FakeDoc[], filter: Record<string, unknown>): FakeDoc[] {
    return docs.filter((doc) => matches(doc, filter));
  }

  function throwDuplicateKey(): never {
    const err = new Error('E11000 duplicate key error collection: writing_questions');
    (err as { code?: number }).code = 11000;
    throw err;
  }

  function writingQuestionsCollection() {
    const docs = stores.writing_questions;
    return {
      async insertOne(doc: FakeDoc) {
        calls.insertOne += 1;
        if (docs.some((d) => d.contentHash === doc.contentHash)) throwDuplicateKey();
        docs.push({ ...doc });
        return { insertedId: doc._id };
      },
      async findOne(filter: Record<string, unknown>) {
        const found = findMatching(docs, filter)[0];
        return found ? { ...found } : null;
      },
      find(filter: Record<string, unknown>) {
        let results = findMatching(docs, filter);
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
        return findMatching(docs, filter).length;
      },
      async findOneAndUpdate(
        filter: Record<string, unknown>,
        update: { $set: Record<string, unknown> },
      ) {
        calls.findOneAndUpdate += 1;
        const target = findMatching(docs, filter)[0];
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
        const targets = findMatching(docs, filter);
        for (const target of targets) Object.assign(target, update.$set);
        return { matchedCount: targets.length };
      },
    };
  }

  function essaysCollection() {
    const docs = stores.essays;
    return {
      async insertOne(doc: FakeDoc) {
        calls.insertOne += 1;
        docs.push({ ...doc });
        return { insertedId: doc._id };
      },
      // Minimal aggregation for the admin submission-count pipeline:
      // $match { questionId: { $in: string[] } } + $group { _id, count }.
      // questionId is compared by plain string equality — the production
      // aggregate never matches ObjectIds, so the fake must not either.
      aggregate(pipeline: Array<Record<string, unknown>>) {
        calls.aggregate += 1;
        // Group results carry `{ _id: string; count: number }` — wider than
        // FakeDoc whose `_id` is an ObjectId — so rows stays loosely typed.
        let rows: Array<Record<string, unknown>> = [...docs];
        for (const stage of pipeline) {
          if ('$match' in stage) {
            const match = stage.$match as { questionId?: { $in?: string[] } };
            const list = match.questionId?.$in;
            if (!list) throw new Error(`Unsupported fake $match: ${JSON.stringify(match)}`);
            rows = rows.filter(
              (doc) => typeof doc.questionId === 'string' && list.includes(doc.questionId),
            );
          } else if ('$group' in stage) {
            const group = stage.$group as { _id: string; count: { $sum: 1 } };
            if (group._id.startsWith('$') === false || '$sum' in group.count === false) {
              throw new Error(`Unsupported fake $group: ${JSON.stringify(group)}`);
            }
            const idField = group._id.slice(1);
            const groups = new Map<string, number>();
            for (const row of rows) {
              const key = String(row[idField]);
              groups.set(key, (groups.get(key) ?? 0) + 1);
            }
            rows = [...groups.entries()].map(([_id, count]) => ({ _id, count }));
          } else {
            throw new Error(`Unsupported fake aggregate stage: ${JSON.stringify(stage)}`);
          }
        }
        return {
          async toArray() {
            return rows.map((row) => ({ ...row }));
          },
        };
      },
    };
  }

  return {
    docs: stores.writing_questions,
    essays: stores.essays,
    calls,
    collection(name: string) {
      if (name === 'essays') return essaysCollection();
      return writingQuestionsCollection();
    },
  };
}

function makeService(seed: FakeDoc[] = [], essaysSeed: FakeDoc[] = []) {
  const db = createFakeDb(seed, essaysSeed);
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

describe('AdminWritingQuestionsService.list submission counts', () => {
  function seedQuestionsWithEssays(): { questions: FakeDoc[]; essays: FakeDoc[] } {
    const questionA = new ObjectId();
    const questionB = new ObjectId();
    const now = new Date();
    const questions: FakeDoc[] = [questionA, questionB].map((id, index) => ({
      _id: id,
      task: 'task1',
      type: 'bar chart',
      title: `Question ${index + 1}`,
      prompt: `Prompt ${index + 1}`,
      tags: [],
      status: 'published',
      contentHash: `hash-${index}`,
      createdAt: new Date(now.getTime() + index),
      updatedAt: new Date(now.getTime() + index),
    }));
    // Exact document shape GradingService.gradeEssay inserts (questionId
    // canonicalized to a lowercase hex string) — proves the list aggregate
    // matches the real write path instead of an ObjectId-shaped convenience.
    const essayDoc = (questionId?: string): FakeDoc => ({
      _id: new ObjectId(),
      userId: 'user-1',
      content: 'essay text',
      question: 'prompt text',
      task: 'task1',
      type: 'bar chart',
      ...(questionId && { questionId }),
      wordCount: 2,
      submittedAt: now,
    });
    const essays: FakeDoc[] = [
      essayDoc(questionA.toHexString()),
      essayDoc(questionA.toHexString()),
      essayDoc(questionA.toHexString()),
      // Custom submission without a question reference — never counted.
      essayDoc(),
    ];
    return { questions, essays };
  }

  it('counts three submitted essays on question A and zero on question B', async () => {
    const { questions, essays } = seedQuestionsWithEssays();
    const { service } = makeService(questions, essays);

    const result = await service.list({ page: 1, limit: 20 });

    const byTitle = new Map(result.items.map((item) => [item.title, item.submissionCount]));
    assert.equal(byTitle.get('Question 1'), 3);
    assert.equal(byTitle.get('Question 2'), 0);
  });

  it('counts zero for every question when the page has no matching essays', async () => {
    const { questions } = seedQuestionsWithEssays();
    const { service } = makeService(questions, []);

    const result = await service.list({ page: 1, limit: 20 });

    assert.ok(result.items.every((item) => item.submissionCount === 0));
  });

  it('skips the essays aggregate entirely for an empty page', async () => {
    const { service, db } = makeService();

    const result = await service.list({ page: 1, limit: 20 });

    assert.equal(result.items.length, 0);
    assert.equal(db.calls.aggregate, 0);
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

describe('AdminWritingQuestionsService.getById', () => {
  const HIDDEN_KEYS = ['contentHash', 'rawPayload', 'writingGuide', 'sourceHash', 'sampleEssayFrameworks'];

  function seedStatusDoc(status: 'draft' | 'published' | 'archived'): FakeDoc {
    return {
      _id: new ObjectId(),
      task: 'task2',
      type: 'discussion',
      title: `Question ${status}`,
      prompt: `Prompt ${status}`,
      tags: [],
      status,
      contentHash: `hash-${status}`,
      // Cache fields present on the runtime doc must stay invisible on the
      // metadata response — the learning-content service owns those reads.
      writingGuide: { sections: [], generatedAt: new Date(), version: 'v' },
      sampleEssayFrameworks: {
        v: { sourceHash: 'internal', sections: [], generatedAt: new Date() },
      },
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  }

  it('returns metadata for draft, published, and archived questions', async () => {
    for (const status of ['draft', 'published', 'archived'] as const) {
      const doc = seedStatusDoc(status);
      const { service } = makeService([doc]);

      const result = await service.getById(String(doc._id));

      assert.equal(result.status, status);
      assert.equal(result.title, `Question ${status}`);
      for (const key of HIDDEN_KEYS) {
        assert.equal(key in result, false, `${key} must stay off the metadata response`);
      }
    }
  });

  it('throws not found for an invalid id or a missing document', async () => {
    const { service } = makeService();

    await assert.rejects(() => service.getById('not-an-object-id'), NotFoundException);
    await assert.rejects(
      () => service.getById(new ObjectId().toHexString()),
      NotFoundException,
    );
  });
});

describe('AdminWritingQuestionsService.update essay-source cascade', () => {
  function seedDocWithEssayCache(status: string): FakeDoc {
    return {
      _id: new ObjectId(),
      task: 'task2',
      type: 'discussion',
      title: 'Cascade question',
      prompt: 'Original prompt.',
      tags: [],
      status,
      contentHash: 'hash-cascade',
      writingGuide: { sections: [], generatedAt: new Date('2026-08-10T00:00:00Z'), version: 'v' },
      sampleEssayFrameworks: {
        [IELTS_WRITING_FRAMEWORK_VERSION]: {
          sourceHash: 'stale-anchor',
          sections: [
            { id: 'introduction', content: 'intro' },
            { id: 'body1', content: 'one' },
            { id: 'body2', content: 'two' },
            { id: 'conclusion', content: 'done' },
          ],
          generatedAt: new Date('2026-08-12T00:00:00Z'),
        },
      },
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  }

  it('attaches the essay cascade when an anchor field changes and keeps caches intact', async () => {
    const doc = seedDocWithEssayCache('published');
    const guideBefore = JSON.stringify(doc.writingGuide);
    const essayBefore = JSON.stringify(doc.sampleEssayFrameworks);
    const { service } = makeService([doc]);

    const result = await service.update(String(doc._id), {
      prompt: 'Rewritten prompt moves the essay anchor.',
    });

    assert.deepEqual(result.cascade, { sampleEssayStale: true, publicWillLazyRegenerate: true });
    // Metadata edits never $unset or rewrite the learning caches.
    assert.equal(JSON.stringify((doc as FakeDoc).writingGuide), guideBefore);
    assert.equal(JSON.stringify((doc as FakeDoc).sampleEssayFrameworks), essayBefore);
  });

  it('flags lazy regeneration only for published questions', async () => {
    const doc = seedDocWithEssayCache('draft');
    const { service } = makeService([doc]);

    const result = await service.update(String(doc._id), { type: 'opinion' });

    assert.deepEqual(result.cascade, { sampleEssayStale: true, publicWillLazyRegenerate: false });
  });

  it('omits the cascade when no essay anchor field changed', async () => {
    const doc = seedDocWithEssayCache('published');
    const { service } = makeService([doc]);

    const result = await service.update(String(doc._id), { title: 'New title only' });

    assert.equal('cascade' in result, false);
  });
});
