import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { transformQuestionsDataset } from '../extract-transform.ts';
import { loadSqlChunksToD1 } from '../load-d1.ts';
import { assertPreflightPassed, runPreflightChecks } from '../preflight-bson-size.ts';
import {
  BUCKET_SIZE, createSqliteReconcileTarget, createWranglerReconcileTarget, reconcileDataset,
} from '../reconcile-3tier.ts';
import { emitSqlChunks } from '../sql-emitter.ts';
import type { MongoQuestionDoc } from '../types.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const INIT_SQL_PATH = resolve(HERE, '../../../packages/db-d1/drizzle/0000_init.sql');
const SEED_ISO = '2026-12-20T05:00:00.000Z';

function openRealD1SchemaDb(): DatabaseSync {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON;');
  const ddl = readFileSync(INIT_SQL_PATH, 'utf8');
  for (const stmt of ddl.split('--> statement-breakpoint').map((s) => s.trim()).filter(Boolean)) {
    db.exec(stmt);
  }
  return db;
}

const makeObjectId = (index: number): string => `65a1b2c3d4e5f607${index.toString(16).padStart(8, '0')}`;

function makeDoc(index: number, withExtras: boolean): MongoQuestionDoc {
  const id = makeObjectId(index);
  return {
    _id: { $oid: id },
    task: index % 2 === 0 ? 'task1' : 'task2',
    type: index % 2 === 0 ? 'bar chart' : 'discussion',
    status: index % 3 === 0 ? 'published' : 'draft',
    title: `Question #${index} Tie\u0302\u0301ng Vie\u0323\u0302t`,
    prompt: `Write an IELTS essay for prompt #${index} with O'Brien's note.`,
    imageUrl: index % 2 === 0 ? `https://r2.writebuddy.test/writing-questions/${id}.png` : undefined,
    sourceImageUrl: index % 2 === 0 ? `https://cms.youpass.vn/assets/00000000-0000-0000-0000-${String(index).padStart(12, '0')}` : undefined,
    tags: ['ielts', `batch-${index % 5}`],
    createdAt: { $date: '2026-12-10T08:00:00.000Z' },
    updatedAt: { $date: '2026-12-11T09:00:00.000Z' },
    ...(withExtras ? {
      visualInventory: { chartType: 'bar', series: ['A', 'B'] },
      writingGuide: {
        version: '2026-08-16-v1', generatedAt: '2026-12-11T09:05:00.000Z',
        sections: [{ kind: 't1-introduction', paraphraseHint: `Hint ${index}` }],
      },
      collocationSuggestions: {
        version: '2026-08-15-v1', generatedAt: '2026-12-11T09:06:00.000Z',
        groups: [{ category: 'Trends', items: [{ phrase: 'steady climb', meaning: 'tăng đều' }] }],
      },
      sampleEssayFrameworks: {
        '2026-08-18-v2': {
          sourceHash: `src-${index}`, generatedAt: '2026-12-11T09:07:00.000Z',
          sections: [{ id: 'body1', content: `Essay body for #${index}` }],
        },
      },
      rawPayload: { source: 'youpass', idx: index },
    } : {}),
  };
}

function executeSqlFiles(db: DatabaseSync, filePaths: string[]): void {
  for (const filePath of filePaths) db.exec(readFileSync(filePath, 'utf8'));
}

test('real 0000_init.sql 2-pass idempotency preserves custom throttle_config & child FK rows + 0 mismatch', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'etl-idemp-'));
  const db = openRealD1SchemaDb();
  try {
    const dataset = transformQuestionsDataset(Array.from({ length: 12 }, (_, i) => makeDoc(i + 1, true)), { seedIso: SEED_ISO });
    assertPreflightPassed(runPreflightChecks(dataset));
    const paths = emitSqlChunks(dataset, dir).files.map((f) => f.filePath);

    // Pass 1: clean load
    executeSqlFiles(db, paths);
    const report1 = await reconcileDataset(dataset, createSqliteReconcileTarget(db));
    assert.equal(report1.ok, true);
    assert.equal(report1.mismatchCount, 0);
    assert.equal(report1.tier1.premiumSeedPresent, true);

    // Admin customizes throttle_config between passes
    db.exec("UPDATE throttle_config SET daily_soft_cap = 99, enabled = 0 WHERE plan = 'premium';");

    // Pass 2: full rerun — must be idempotent, keep custom throttle_config, and never drop FK children
    executeSqlFiles(db, paths);
    const customRow = db
      .prepare("SELECT daily_soft_cap, enabled FROM throttle_config WHERE plan = 'premium'")
      .get() as { daily_soft_cap: number; enabled: number };
    assert.deepEqual({ ...customRow }, { daily_soft_cap: 99, enabled: 0 });
    assert.equal(db.prepare('PRAGMA foreign_key_check;').all().length, 0);

    const report2 = await reconcileDataset(dataset, createSqliteReconcileTarget(db));
    assert.equal(report2.ok, true);
    assert.equal(report2.mismatchCount, 0);
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('multi-bucket (>1000 rows) reconcile passes and 1-char tamper detects exact bucket + ID', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'etl-bucket-'));
  const db = openRealD1SchemaDb();
  try {
    const total = BUCKET_SIZE + 5; // 1005 rows -> bucket 0 (1000) + bucket 1 (5)
    const dataset = transformQuestionsDataset(Array.from({ length: total }, (_, i) => makeDoc(i, i < 3)), { seedIso: SEED_ISO });
    assertPreflightPassed(runPreflightChecks(dataset));
    const emitted = emitSqlChunks(dataset, dir, { chunkCapBytes: 250_000 });
    assert.ok(emitted.files.length >= 4);

    executeSqlFiles(db, emitted.files.map((f) => f.filePath));
    const target = createSqliteReconcileTarget(db);
    const cleanReport = await reconcileDataset(dataset, target);
    assert.equal(cleanReport.ok, true);
    assert.equal(cleanReport.mismatchCount, 0);

    // Tamper 1 character in row 1002 (bucketIndex === 1)
    const tamperedId = dataset.questions[BUCKET_SIZE + 2]!.id;
    db.prepare('UPDATE writing_questions SET title = title || ? WHERE id = ?').run('!', tamperedId);

    const tamperedReport = await reconcileDataset(dataset, target);
    assert.equal(tamperedReport.ok, false);
    assert.equal(tamperedReport.tier3.mismatches.length, 1);
    assert.equal(tamperedReport.tier3.mismatches[0]?.table, 'writing_questions');
    assert.equal(tamperedReport.tier3.mismatches[0]?.bucketIndex, 1);
    assert.equal(tamperedReport.tier3.mismatches[0]?.firstMismatchId, tamperedId);
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('load-d1 executes chunks in topological order with --resume-from & wrangler target parses JSON', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'etl-load-'));
  try {
    emitSqlChunks(transformQuestionsDataset([makeDoc(1, true)], { seedIso: SEED_ISO }), dir);
    const calls: Array<{ cmd: string; args: string[] }> = [];
    const res = await loadSqlChunksToD1({
      sqlDir: dir, database: 'writebuddy-staging', remote: true,
      resumeFrom: '003-writing-question-surfaces-001.sql',
      executor: (cmd, args) => { calls.push({ cmd, args }); },
    });
    assert.deepEqual(res.skipped, ['001-throttle-config.sql', '002-writing-questions-001.sql']);
    assert.deepEqual(res.executed, ['003-writing-question-surfaces-001.sql', '004-writing-question-raw-payloads-001.sql']);
    assert.equal(calls.length, 2);
    assert.equal(calls[0]?.args.includes('--remote'), true);
    assert.equal(calls[0]?.args.some((a) => a.startsWith('--file=')), true);

    await assert.rejects(
      () => loadSqlChunksToD1({ sqlDir: dir, database: 'db', remote: false, resumeFrom: '999-missing.sql' }),
      /not found/,
    );

    const wranglerTarget = createWranglerReconcileTarget('writebuddy-staging', {
      remote: true,
      executor: (_cmd, args) => {
        assert.ok(args.includes('--remote') && args.includes('--json') && args.includes('--command'));
        return '▲ [WARNING] proxy\n[{"success":true,"results":[{"cnt":42}]}]';
      },
    });
    assert.deepEqual(await wranglerTarget.query<{ cnt: number }>('SELECT 42 AS cnt'), [{ cnt: 42 }]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
