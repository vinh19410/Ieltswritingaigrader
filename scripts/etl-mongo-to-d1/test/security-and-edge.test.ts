import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { parseCliArgs } from '../cli.ts';
import { transformQuestionsDataset } from '../extract-transform.ts';
import { listOrderedSqlChunks } from '../load-d1.ts';
import { assertPreflightPassed, runPreflightChecks } from '../preflight-bson-size.ts';
import { createSqliteReconcileTarget, createWranglerReconcileTarget, reconcileDataset } from '../reconcile-3tier.ts';
import { loadMongoClientConstructor } from '../source-readers.ts';
import { emitSqlChunks } from '../sql-emitter.ts';
import type { MongoQuestionDoc } from '../types.ts';
import { extractObjectIdHex } from '../utf8-nfc-escape.ts';
import { resolveWranglerBin } from '../wrangler-cli.ts';

const INIT_SQL = resolve(dirname(fileURLToPath(import.meta.url)), '../../../packages/db-d1/drizzle/0000_init.sql');
const SEED_ISO = '2026-12-20T05:00:00.000Z';
const oid = (n: number): string => `65b1b2c3d4e5f607${n.toString(16).padStart(8, '0')}`;

function openRealD1Db(): DatabaseSync {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON;');
  for (const s of readFileSync(INIT_SQL, 'utf8').split('--> statement-breakpoint').map((x) => x.trim()).filter(Boolean)) {
    db.exec(s);
  }
  return db;
}

function makeDoc(n: number, overrides: Partial<MongoQuestionDoc> = {}): MongoQuestionDoc {
  const id = oid(n);
  return {
    _id: { $oid: id }, task: n % 2 === 0 ? 'task1' : 'task2', type: 'bar chart', status: 'published',
    title: `Security Edge Q#${n}`, prompt: `Write about topic #${n}.`,
    imageUrl: `https://r2.writebuddy.test/writing-questions/${id}.png`,
    sourceImageUrl: `https://cms.youpass.vn/assets/${id}.png`,
    createdAt: { $date: '2026-12-10T00:00:00.000Z' }, updatedAt: { $date: '2026-12-11T00:00:00.000Z' },
    writingGuide: { version: 'v1', generatedAt: '2026-12-11T00:01:00.000Z', sections: [{ id: 's1' }] },
    collocationSuggestions: { version: 'v1', generatedAt: '2026-12-11T00:02:00.000Z', groups: [{ g: 'g1' }] },
    rawPayload: { idx: n },
    ...overrides,
  };
}

test('P1-1: rejects path traversal & non-24-hex questionId during offload without touching disk', () => {
  const dir = mkdtempSync(join(tmpdir(), 'etl-p11-'));
  try {
    const ds = transformQuestionsDataset([makeDoc(1, { rawPayload: { blob: 'x'.repeat(70_000) } })], { seedIso: SEED_ISO });
    for (const badId of ['../../escape-attempt', 'not-24-hex', '65b1b2c3d4e5f6070000000g']) {
      ds.rawPayloads[0]!.questionId = badId;
      const report = runPreflightChecks(ds, { offloadDir: dir });
      assert.equal(report.ok, false);
      assert.match(report.violations[0]?.reason ?? '', /24-hex/);
      assert.equal(readdirSync(dir).length, 0);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('P1-2: Tier-3 keyset pagination (pageSize=2) across all 3 tables & strict Wrangler checks', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'etl-p12-'));
  const db = openRealD1Db();
  try {
    const ds = transformQuestionsDataset(Array.from({ length: 5 }, (_, i) => makeDoc(i + 1)), { seedIso: SEED_ISO });
    assertPreflightPassed(runPreflightChecks(ds));
    for (const f of emitSqlChunks(ds, dir).files) db.exec(readFileSync(f.filePath, 'utf8'));
    const queries: string[] = [];
    const baseTarget = createSqliteReconcileTarget(db);
    const spyTarget = {
      async query<T extends Record<string, unknown>>(sql: string): Promise<T[]> {
        queries.push(sql);
        return baseTarget.query<T>(sql);
      },
    };
    const okReport = await reconcileDataset(ds, spyTarget, { pageSize: 2, bucketSize: 1000 });
    assert.equal(okReport.ok, true);
    assert.ok(queries.some((q) => q.includes('WHERE id >') && q.includes('LIMIT 2')));
    assert.ok(queries.some((q) => q.includes('WHERE (question_id, surface_type, version) >') && q.includes('LIMIT 2')));
    assert.ok(queries.some((q) => q.includes('WHERE question_id >') && q.includes('LIMIT 2')));

    const lastId = ds.questions[4]!.id;
    db.prepare('UPDATE writing_question_surfaces SET source_hash = source_hash || ? WHERE question_id = ? AND surface_type = ?')
      .run('!', lastId, 'writing_guide');
    db.prepare('UPDATE writing_questions SET title = title || ? WHERE id = ?').run('X', lastId);
    const tampered = await reconcileDataset(ds, baseTarget, { pageSize: 2, bucketSize: 1000 });
    assert.equal(tampered.ok, false);
    assert.equal(tampered.tier3.mismatches.some((m) => m.table === 'writing_questions' && m.firstMismatchId === lastId), true);
    assert.equal(tampered.tier3.mismatches.some((m) => m.table === 'writing_question_surfaces' && m.firstMismatchId === `${lastId}:writing_guide:v1`), true);

    const wranglerOk = createWranglerReconcileTarget('db-staging', {
      remote: true, wranglerEnv: 'staging',
      executor: (_cmd, args) => {
        assert.ok(args.includes('--yes') && args.includes('--env') && args.includes('staging'));
        return '[{"success":true,"results":[{"cnt":1}]}]';
      },
    });
    assert.deepEqual(await wranglerOk.query('SELECT 1 AS cnt'), [{ cnt: 1 }]);
    for (const badOut of ['[]', '[{"results":[{"cnt":1}]}]', '[{"success":false}]']) {
      await assert.rejects(() => createWranglerReconcileTarget('db-staging', { executor: () => badOut }).query('SELECT 1'), /Wrangler D1 query failed/);
    }
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('P1-3: blocks data: URI on doc.sourceImageUrl even when doc.imageUrl is valid R2 (transform + preflight)', () => {
  const badDoc = makeDoc(1, {
    imageUrl: 'https://r2.writebuddy.test/writing-questions/valid.png',
    sourceImageUrl: 'data:image/png;base64,iVBORw0KGgo=',
  });
  assert.throws(() => transformQuestionsDataset([badDoc], { seedIso: SEED_ISO }), /data: URI/);
  const ds = transformQuestionsDataset([makeDoc(2)], { seedIso: SEED_ISO });
  ds.questions[0]!.metaJson = JSON.stringify({
    imageUrl: 'https://r2.writebuddy.test/writing-questions/valid.png',
    sourceImageUrl: '  DATA:image/jpeg;base64,AAAA',
  });
  const report = runPreflightChecks(ds);
  assert.equal(report.ok, false);
  assert.ok(report.violations.some((v) => v.reason.includes('meta_json.sourceImageUrl')));
});

test('P1-4: 55KB quote-heavy rawPayload offloads; >=80KB question/surface fails preflight; emitter preserves old chunks on error', () => {
  const dir = mkdtempSync(join(tmpdir(), 'etl-p14-'));
  const outDir = join(dir, 'sql');
  const offloadDir = join(dir, 'offload');
  try {
    const quoteBlob = "'".repeat(30_000) + 'a'.repeat(25_000);
    const dsQuote = transformQuestionsDataset([makeDoc(1, { rawPayload: { q: quoteBlob } })], { seedIso: SEED_ISO });
    const preflightQuote = runPreflightChecks(dsQuote, { offloadDir });
    assert.equal(preflightQuote.ok, true);
    assert.equal(preflightQuote.offloads.length, 1);
    assert.equal(dsQuote.rawPayloads[0]?.rawPayloadJson, null);
    assert.equal(existsSync(preflightQuote.offloads[0]!.filePath), true);

    const dsBigQ = transformQuestionsDataset([makeDoc(2, { prompt: "'".repeat(42_000) })], { seedIso: SEED_ISO });
    const failQ = runPreflightChecks(dsBigQ);
    assert.equal(failQ.ok, false);
    assert.ok(failQ.violations.some((v) => v.table === 'writing_questions' && v.limit === 80_000));

    const dsBigS = transformQuestionsDataset([makeDoc(3)], { seedIso: SEED_ISO });
    dsBigS.surfaces[0]!.payloadJson = JSON.stringify({ s: 'x'.repeat(80_000) });
    const failS = runPreflightChecks(dsBigS);
    assert.equal(failS.ok, false);
    assert.ok(failS.violations.some((v) => v.table === 'writing_question_surfaces' && v.limit === 80_000));

    assert.equal(emitSqlChunks(dsQuote, outDir).files.length, 4);
    const sentinel = readFileSync(join(outDir, '001-throttle-config.sql'), 'utf8');
    assert.throws(() => emitSqlChunks(dsBigQ, outDir), /80000 B limit/);
    assert.equal(readFileSync(join(outDir, '001-throttle-config.sql'), 'utf8'), sentinel);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('P1-5 & P2-1 & P2-2: bin/mongo resolution, CLI flags, no-disk preflight, chunk filter, case dedupe & UNIQUE fail-closed', async () => {
  assert.ok(resolveWranglerBin().endsWith('/node_modules/.bin/wrangler'));
  assert.ok(existsSync(resolveWranglerBin()));
  assert.equal(resolveWranglerBin('/custom/wrangler'), '/custom/wrangler');
  assert.equal(typeof (await loadMongoClientConstructor()), 'function');

  const cli = parseCliArgs(['load', '--database', 'wb', '--wrangler-bin', '/opt/w', '--wrangler-env', 'staging']);
  assert.equal(cli.wranglerBin, '/opt/w');
  assert.equal(cli.wranglerEnv, 'staging');

  const dsRam = transformQuestionsDataset([makeDoc(1, { rawPayload: { b: 'x'.repeat(70_000) } })], { seedIso: SEED_ISO });
  assert.equal(runPreflightChecks(dsRam, { writeOffloadFiles: false }).ok, true);
  assert.equal(dsRam.rawPayloads[0]?.rawPayloadJson, null);
  assert.equal(dsRam.rawPayloads[0]?.rawPayloadR2Key, `etl-raw-payloads/${oid(1)}.json`);

  const dir = mkdtempSync(join(tmpdir(), 'etl-p22-'));
  const db = openRealD1Db();
  try {
    writeFileSync(join(dir, '001-throttle-config.sql'), 'SELECT 1;', 'utf8');
    writeFileSync(join(dir, '002-writing-questions-001.sql'), 'SELECT 1;', 'utf8');
    writeFileSync(join(dir, '999-stray-notes.sql'), 'DROP TABLE writing_questions;', 'utf8');
    assert.deepEqual(listOrderedSqlChunks(dir), ['001-throttle-config.sql', '002-writing-questions-001.sql']);

    assert.equal(extractObjectIdHex('65A1B2C3D4E5F60718293A01'), '65a1b2c3d4e5f60718293a01');
    assert.throws(
      () => transformQuestionsDataset([makeDoc(1, { _id: oid(1).toUpperCase() }), makeDoc(1, { _id: oid(1).toLowerCase() })], { seedIso: SEED_ISO }),
      /Duplicate question id/,
    );
    const ds1 = transformQuestionsDataset([makeDoc(1, { contentHash: 'shared-hash-1' })], { seedIso: SEED_ISO });
    const ds2 = transformQuestionsDataset([makeDoc(2, { contentHash: 'shared-hash-1' })], { seedIso: SEED_ISO });
    for (const f of emitSqlChunks(ds1, join(dir, 'pass1')).files) db.exec(readFileSync(f.filePath, 'utf8'));
    const pass2Q = emitSqlChunks(ds2, join(dir, 'pass2')).files.find((f) => f.filename.startsWith('002-'))!;
    assert.throws(() => db.exec(readFileSync(pass2Q.filePath, 'utf8')), /UNIQUE constraint failed: writing_questions\.content_hash/);
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
