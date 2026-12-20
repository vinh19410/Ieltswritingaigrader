import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { DrizzleD1Database } from 'drizzle-orm/d1';
import { batchInsertD1 } from '../src/d1-batch-insert.js';
import { writingQuestions } from '../src/schema/questions.js';

function createMockDb() {
  const chunkSizes: number[] = [];
  const batchSizes: number[] = [];
  const db = {
    insert: () => ({
      values: (rows: ReadonlyArray<unknown>) => {
        chunkSizes.push(rows.length);
        return { kind: 'insert', count: rows.length };
      },
    }),
    batch: async (stmts: ReadonlyArray<unknown>) => {
      batchSizes.push(stmts.length);
      return [];
    },
  } as unknown as DrizzleD1Database<Record<string, never>>;

  return { db, chunkSizes, batchSizes };
}

function makeQuestionRows(count: number) {
  return Array.from({ length: count }, (_, idx) => ({
    id: `q-${idx}`,
    contentHash: `hash-${idx}`,
    task: 'task2',
    status: 'published',
    title: `Title ${idx}`,
    promptText: `Prompt ${idx}`,
    createdAt: '2026-12-19T00:00:00.000Z',
    updatedAt: '2026-12-19T00:00:00.000Z',
  }));
}

describe('batchInsertD1', () => {
  it('infers columnCount from getTableColumns(table) when omitted (14 cols -> 6 rows/stmt)', async () => {
    const { db, chunkSizes, batchSizes } = createMockDb();
    const rows = makeQuestionRows(50);

    const stats = await batchInsertD1(db, writingQuestions, rows);

    assert.equal(stats.statementsExecuted, 9);
    assert.equal(stats.batchesExecuted, 1);
    assert.deepEqual(chunkSizes, [6, 6, 6, 6, 6, 6, 6, 6, 2]);
    assert.deepEqual(batchSizes, [9]);
  });

  it('guards against under-counted columnCount (passing 2 on 14-col table still chunks at 6 rows/stmt)', async () => {
    const { db, chunkSizes, batchSizes } = createMockDb();
    const rows = makeQuestionRows(50);

    const stats = await batchInsertD1(db, writingQuestions, rows, 2);

    assert.equal(stats.statementsExecuted, 9);
    assert.equal(stats.batchesExecuted, 1);
    assert.deepEqual(chunkSizes, [6, 6, 6, 6, 6, 6, 6, 6, 2]);
    assert.deepEqual(batchSizes, [9]);
  });

  it('respects a larger caller-supplied columnCount', async () => {
    const { db, chunkSizes } = createMockDb();
    const rows = makeQuestionRows(10);

    const stats = await batchInsertD1(db, writingQuestions, rows, 30);

    assert.equal(stats.statementsExecuted, 4);
    assert.deepEqual(chunkSizes, [3, 3, 3, 1]);
  });

  it('throws RangeError for invalid columnCount and statementsPerBatch', async () => {
    const { db } = createMockDb();
    const rows = makeQuestionRows(2);

    for (const badCol of [0, -1, 1.5, Number.NaN]) {
      await assert.rejects(
        () => batchInsertD1(db, writingQuestions, rows, badCol),
        RangeError,
        `Expected RangeError for columnCount=${badCol}`,
      );
    }

    await assert.rejects(() => batchInsertD1(db, writingQuestions, rows, 12, 0), RangeError);
    await assert.rejects(() => batchInsertD1(db, writingQuestions, [], 0), RangeError);
  });

  it('returns zero counts without executing batches when rows is empty', async () => {
    const { db, chunkSizes, batchSizes } = createMockDb();
    const stats = await batchInsertD1(db, writingQuestions, []);
    assert.deepEqual(stats, { statementsExecuted: 0, batchesExecuted: 0 });
    assert.deepEqual(chunkSizes, []);
    assert.deepEqual(batchSizes, []);
  });
});
