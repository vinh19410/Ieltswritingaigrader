import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildBackfillPlan,
  buildScanFilter,
  validateBackfillRuntimeConfig,
  type GradingResultDocument,
} from './backfill-grading-subcriteria-cap-at-9.js';

describe('buildBackfillPlan', () => {
  it('caps numeric subCriteria > 9 to 9 and records diagnostics', () => {
    const docs: GradingResultDocument[] = [
      {
        _id: 'doc-1',
        essayId: 'essay-1',
        taskResponse: { subCriteria: { wordCount: 10, relevanceToPrompt: 9 } },
        coherenceCohesion: { subCriteria: { paragraphing: 8 } },
      },
      {
        _id: 'doc-2',
        essayId: 'essay-2',
        taskResponse: { subCriteria: { wordCount: 9, positionClarity: 7 } },
        lexicalResource: { subCriteria: { vocabularyRange: 6 } },
      },
      {
        _id: 'doc-3',
        essayId: 'essay-3',
        lexicalResource: { subCriteria: { vocabularyRange: '10' as unknown as number } },
        grammaticalRange: { subCriteria: { grammarAccuracy: 12.5 } },
      },
    ];

    const plan = buildBackfillPlan(docs);

    assert.equal(plan.scanned, 3);
    assert.equal(plan.unchanged, 1); // doc-2 has no field > 9
    assert.equal(plan.updates.length, 2);

    const paths = plan.updates
      .map((u) => `${String(u._id)}:${u.criterion}.${u.key}=${u.oldValue}->${u.newValue}`)
      .sort();
    assert.deepEqual(paths, [
      'doc-1:taskResponse.wordCount=10->9',
      'doc-3:grammaticalRange.grammarAccuracy=12.5->9',
    ]);

    assert.equal(plan.skippedNonNumeric.length, 1);
    assert.equal(plan.skippedNonNumeric[0]._id, 'doc-3');
    assert.equal(plan.skippedNonNumeric[0].criterion, 'lexicalResource');
    assert.equal(plan.skippedNonNumeric[0].key, 'vocabularyRange');
  });

  it('returns zero updates when every value ≤ 9 (idempotent state)', () => {
    const docs: GradingResultDocument[] = [
      {
        _id: 'a',
        essayId: 'e',
        taskResponse: { subCriteria: { wordCount: 9, relevanceToPrompt: 8 } },
        coherenceCohesion: { subCriteria: { paragraphing: 7 } },
        lexicalResource: { subCriteria: { vocabularyRange: 6 } },
        grammaticalRange: { subCriteria: { grammarAccuracy: 5 } },
      },
    ];
    const plan = buildBackfillPlan(docs);
    assert.equal(plan.updates.length, 0);
    assert.equal(plan.unchanged, 1);
    assert.equal(plan.skippedNonNumeric.length, 0);
  });

  it('tolerates missing criteria buckets and missing subCriteria', () => {
    const docs: GradingResultDocument[] = [
      { _id: 'a', essayId: 'e' },
      { _id: 'b', essayId: 'e', taskResponse: {} },
    ];
    const plan = buildBackfillPlan(docs);
    assert.equal(plan.updates.length, 0);
    assert.equal(plan.unchanged, 2);
  });
});

describe('validateBackfillRuntimeConfig', () => {
  it('rejects --apply without matching --confirm-db', () => {
    assert.throws(() =>
      validateBackfillRuntimeConfig({
        uri: 'mongodb://x',
        dbName: 'prod',
        apply: true,
        confirmDb: 'wrong',
        batchSize: 100,
      }),
    );
  });

  it('accepts --apply when confirm-db matches', () => {
    const cfg = validateBackfillRuntimeConfig({
      uri: 'mongodb://x',
      dbName: 'prod',
      apply: true,
      confirmDb: 'prod',
      batchSize: 100,
    });
    assert.equal(cfg.apply, true);
    assert.equal(cfg.dbName, 'prod');
  });

  it('rejects missing MONGODB_URI / MONGODB_DB_NAME', () => {
    assert.throws(() =>
      validateBackfillRuntimeConfig({ uri: undefined, dbName: 'x', apply: false, confirmDb: undefined, batchSize: 1 }),
    );
    assert.throws(() =>
      validateBackfillRuntimeConfig({ uri: 'mongodb://x', dbName: undefined, apply: false, confirmDb: undefined, batchSize: 1 }),
    );
  });
});

describe('buildScanFilter', () => {
  it('emits an $expr filter checking all four criteria buckets', () => {
    const filter = buildScanFilter();
    assert.ok(filter.$expr);
    const dollarOr = (filter.$expr as { $or: unknown[] }).$or;
    assert.equal(Array.isArray(dollarOr), true);
    assert.equal(dollarOr.length, 4);
  });
});
