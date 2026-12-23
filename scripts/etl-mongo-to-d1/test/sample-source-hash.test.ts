import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { COLLOCATION_PROMPT_VERSION } from '../../../apps/api-worker/src/services/collocation-surface.ts';
import {
  computeSampleSourceHash,
  parseJsonSafe,
  tryParseCachedSampleEssay,
} from '../../../apps/api-worker/src/services/sample-essay-anchors.ts';
import { parseVisualInventoryJson } from '../../../apps/api-worker/src/services/surface-task1-guard.ts';
import { GUIDE_SCHEMA_VERSION } from '../../../packages/contracts/src/writing-question-contracts.ts';
import { IELTS_WRITING_FRAMEWORK_VERSION } from '../../../packages/domain/src/ielts-writing-framework/ielts-writing-framework.ts';
import { createSampleSourceHash } from '../../../packages/domain/src/ielts-writing-framework/sample-source-identity.ts';
import { transformQuestionsDataset } from '../extract-transform.ts';
import { createSqliteReconcileTarget, reconcileDataset } from '../reconcile-3tier.ts';
import { WORKER_COLLOCATIONS_VERSION, WORKER_GUIDE_VERSION } from '../sample-source-hash.ts';
import { buildQuestionUpsertSql, buildSurfaceUpsertSql, buildThrottleSeedSql } from '../sql-statements.ts';
import type { MongoQuestionDoc, QuestionsEtlDataset } from '../types.ts';

const INIT_SQL = resolve(dirname(fileURLToPath(import.meta.url)), '../../../packages/db-d1/drizzle/0000_init.sql');
const SEED_ISO = '2026-12-20T05:00:00.000Z';
const IMAGE_URL = 'https://r2.writebuddy.test/writing-questions/a.png';
const SECTION_IDS = {
  task1: ['introduction', 'overview', 'body1', 'body2'],
  task2: ['introduction', 'body1', 'body2', 'conclusion'],
};

/** Mongo-driver shaped doc (real Date values) stamped exactly like the Mongo API stamps it. */
function makeDoc(task: 'task1' | 'task2', overrides: Partial<MongoQuestionDoc> = {}): MongoQuestionDoc {
  const visual = task === 'task1' ? { visualContentHash: 'visual-1' } : {};
  const doc = {
    _id: task === 'task1' ? '65c1b2c3d4e5f60700000001' : '65c1b2c3d4e5f60700000002',
    task,
    type: task === 'task1' ? 'map' : 'agree_or_disagree',
    status: 'published',
    title: `Question ${task}`,
    // Decomposed Vietnamese: the ETL stores NFC, the Mongo hash covered the original bytes.
    prompt: `Tie\u0302\u0301ng Vie\u0323\u0302t  prompt for ${task}`,
    updatedAt: new Date('2026-12-11T00:00:00.000Z'),
    writingGuide: {
      sections: [{ kind: 'intro', thesisHint: 'Go\u0323\u0301i y\u0301' }],
      generatedAt: new Date('2026-12-11T00:01:00.123Z'),
      version: GUIDE_SCHEMA_VERSION,
      ...visual,
    },
    collocationSuggestions: {
      groups: [{ category: 'Trends', items: [{ phrase: 'steady climb', meaning: 'ta\u0306ng đều' }] }],
      generatedAt: new Date('2026-12-11T00:02:00.456Z'),
      version: COLLOCATION_PROMPT_VERSION,
      ...visual,
    },
    ...(task === 'task1' ? {
      imageUrl: IMAGE_URL,
      visualInventory: {
        visualType: 'map', features: [{ label: 'Harbour bridge', change: 'appear' }],
        imageContentHash: 'visual-1', imageUrl: IMAGE_URL,
        generatedAt: new Date('2026-12-11T00:00:30.000Z'), version: '2026-08-18-v1',
      },
    } : {}),
    ...overrides,
  };
  const sourceHash = createSampleSourceHash(doc as unknown as Parameters<typeof createSampleSourceHash>[0]);
  return {
    ...doc,
    sampleEssayFrameworks: {
      [IELTS_WRITING_FRAMEWORK_VERSION]: {
        sourceHash,
        generatedAt: new Date('2026-12-11T00:03:00.000Z'),
        sections: SECTION_IDS[task].map((id) => ({ id, content: `Essay ${id}` })),
      },
    },
  };
}

const transform = (doc: MongoQuestionDoc): QuestionsEtlDataset =>
  transformQuestionsDataset([doc], { seedIso: SEED_ISO });

const legacyHashOf = (doc: MongoQuestionDoc): string =>
  (doc.sampleEssayFrameworks as Record<string, { sourceHash: string }>)[IELTS_WRITING_FRAMEWORK_VERSION]!.sourceHash;

/** Replays the worker's cache lookup on emitted rows using the worker's own functions. */
function readThroughWorker(ds: QuestionsEtlDataset) {
  const question = ds.questions[0]!;
  const find = (type: string, version: string) =>
    ds.surfaces.find((s) => s.surfaceType === type && s.version === version) ?? null;
  const sample = find('sample_essay', IELTS_WRITING_FRAMEWORK_VERSION);
  const expectedHash = computeSampleSourceHash(
    { ...question, rawPayloadR2Key: null } as unknown as Parameters<typeof computeSampleSourceHash>[0],
    question.task,
    parseJsonSafe(find('writing_guide', GUIDE_SCHEMA_VERSION)?.payloadJson),
    parseJsonSafe(find('collocations', COLLOCATION_PROMPT_VERSION)?.payloadJson),
    parseVisualInventoryJson(question.visualInventoryJson),
  );
  return { sample, hit: tryParseCachedSampleEssay(question.task, question.id, sample, expectedHash) };
}

test('surface versions used for re-stamping equal the versions the worker reads', () => {
  assert.equal(WORKER_COLLOCATIONS_VERSION, COLLOCATION_PROMPT_VERSION);
  assert.equal(WORKER_GUIDE_VERSION, GUIDE_SCHEMA_VERSION);
});

for (const task of ['task1', 'task2'] as const) {
  test(`${task}: a current essay is re-stamped and accepted by the worker cache lookup`, () => {
    const doc = makeDoc(task);
    const { sample, hit } = readThroughWorker(transform(doc));
    assert.notEqual(sample?.sourceHash, legacyHashOf(doc));
    assert.deepEqual(hit?.sections.map((s) => s.id), SECTION_IDS[task]);
    assert.equal(hit?.generatedAt, '2026-12-11T00:03:00.000Z');
  });

  test(`${task}: Extended JSON export yields the same rows as the Mongo driver`, () => {
    const doc = makeDoc(task);
    const extended = JSON.parse(JSON.stringify(doc), (key, value: unknown) =>
      key === 'generatedAt' || key === 'updatedAt' ? { $date: value } : value) as MongoQuestionDoc;
    assert.deepEqual(transform(extended), transform(doc));
  });

  test(`${task}: a stale essay keeps its hash and stays a worker cache miss`, () => {
    for (const change of [
      { prompt: 'Edited prompt' },
      { writingGuide: { sections: [{ kind: 'intro' }], generatedAt: new Date(SEED_ISO), version: GUIDE_SCHEMA_VERSION } },
      { collocationSuggestions: undefined },
    ]) {
      const doc = { ...makeDoc(task), ...change };
      const { sample, hit } = readThroughWorker(transform(doc));
      assert.equal(sample?.sourceHash, legacyHashOf(doc));
      assert.equal(hit, null);
    }
  });

  test(`${task}: essays stamped without guide and/or collocations are still accepted`, () => {
    for (const missing of [
      { writingGuide: undefined },
      { collocationSuggestions: undefined },
      { writingGuide: undefined, collocationSuggestions: undefined },
    ]) {
      const { hit } = readThroughWorker(transform(makeDoc(task, missing)));
      assert.ok(hit, `expected a hit when missing ${Object.keys(missing).join(', ')}`);
    }
  });
}

test('guide/collocations of another version are treated as absent, like the worker does', () => {
  const base = makeDoc('task2');
  const doc = makeDoc('task2', {
    writingGuide: { ...(base.writingGuide as object), version: 'old-guide' },
    collocationSuggestions: { ...(base.collocationSuggestions as object), version: 'old-collocations' },
  });
  const { sample, hit } = readThroughWorker(transform(doc));
  assert.ok(hit);
  assert.equal(sample?.sourceHash, readThroughWorker(transform(makeDoc('task2', {
    writingGuide: undefined, collocationSuggestions: undefined,
  }))).sample?.sourceHash);
});

test('an essay of an older framework version keeps its hash even when it matches', () => {
  const doc = makeDoc('task2');
  const entry = (doc.sampleEssayFrameworks as Record<string, unknown>)[IELTS_WRITING_FRAMEWORK_VERSION];
  const ds = transform({ ...doc, sampleEssayFrameworks: { '2026-08-16-v1': entry } });
  assert.equal(ds.surfaces.find((s) => s.surfaceType === 'sample_essay')?.sourceHash, legacyHashOf(doc));
});

test('3-tier reconcile passes on re-stamped rows and flags a row still carrying the Mongo hash', async () => {
  const doc = makeDoc('task1');
  const ds = transform(doc);
  const db = new DatabaseSync(':memory:');
  try {
    for (const stmt of readFileSync(INIT_SQL, 'utf8').split('--> statement-breakpoint')) db.exec(stmt);
    ds.throttleConfigs.forEach((r) => db.exec(buildThrottleSeedSql(r)));
    ds.questions.forEach((r) => db.exec(buildQuestionUpsertSql(r)));
    ds.surfaces.forEach((r) => db.exec(buildSurfaceUpsertSql(r)));
    const target = createSqliteReconcileTarget(db);
    assert.equal((await reconcileDataset(ds, target)).mismatchCount, 0);

    db.prepare("UPDATE writing_question_surfaces SET source_hash = ? WHERE surface_type = 'sample_essay'")
      .run(legacyHashOf(doc));
    const report = await reconcileDataset(ds, target);
    assert.deepEqual(report.tier3.mismatches.map((m) => m.table), ['writing_question_surfaces']);
  } finally {
    db.close();
  }
});
