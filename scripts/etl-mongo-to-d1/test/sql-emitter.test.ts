import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { computeParityContentHash, readQuestionsFromFile, transformQuestionsDataset } from '../extract-transform.ts';
import { assertPreflightPassed, runPreflightChecks } from '../preflight-bson-size.ts';
import { buildQuestionUpsertSql, emitSqlChunks, MAX_STATEMENT_BYTES, PRAGMA_DEFER_FK_LINE } from '../sql-emitter.ts';
import type { MongoQuestionDoc } from '../types.ts';
import { normalizeCleanText, sanitizeJsonValue, sqlLiteral, toUtcIso24Strict } from '../utf8-nfc-escape.ts';

const SEED_ISO = '2026-12-20T05:00:00.000Z';

function makeBaseDoc(overrides: Partial<MongoQuestionDoc> = {}): MongoQuestionDoc {
  return {
    _id: { $oid: '65a1b2c3d4e5f60718293a01' },
    task: 'task1',
    type: 'bar chart',
    status: 'published',
    title: "Tie\u0302\u0301ng Vie\u0323\u0302t O'Brien\0 📊",
    prompt: 'Describe the chart\0 accurately 🔥',
    imageUrl: 'https://r2.writebuddy.test/writing-questions/clean.png',
    sourceImageUrl: 'https://cms.youpass.vn/assets/11111111-2222-3333-4444-555555555555',
    sourceUrl: 'https://youpass.vn/questions/1',
    tags: ['ielts', 'bar\0-chart'],
    difficulty: 'band7',
    sampleAnswer: "O'Brien's sample",
    sourceName: 'youpass',
    importedAt: { $date: { $numberLong: '1766200000000' } },
    createdAt: { $date: '2026-12-01T10:00:00+07:00' },
    updatedAt: { $date: '2026-12-02T12:30:00.500Z' },
    visualInventory: { count: { $numberInt: '3' }, ratio: { $numberDouble: '1.5' }, total: { $numberLong: '42' } },
    writingGuide: {
      version: '2026-08-16-v1',
      visualContentHash: 'vh-1',
      generatedAt: { $date: '2026-12-02T12:31:00Z' },
      sections: [{ kind: 't1-introduction', paraphraseHint: 'Tie\u0302\u0301ng Vie\u0323\u0302t' }],
    },
    collocationSuggestions: {
      generatedAt: { $date: '2026-12-02T12:32:00Z' },
      groups: [{ category: 'Data', items: [{ phrase: 'sharp rise', meaning: 'ta\u0306ng ma\u0323nh' }] }],
    },
    sampleEssayFrameworks: {
      '2026-08-18-v2': {
        sourceHash: 'sh-2',
        generatedAt: { $date: '2026-12-02T12:33:00Z' },
        sections: [{ id: 'intro', content: 'The bar chart illustrates...' }],
      },
    },
    rawPayload: { nested: { id: { $oid: '65a1b2c3d4e5f60718293a01' }, note: 'raw\0text' } },
    ...overrides,
  };
}

test('utf8-nfc-escape normalizes Vietnamese NFC, strips NUL, escapes quotes & unwraps Extended JSON', () => {
  assert.equal(normalizeCleanText('Tie\u0302\u0301ng\0 Vie\u0323\u0302t'), 'Tiếng Việt');
  assert.equal(sqlLiteral("O'Brien's\0 📊"), "'O''Brien''s 📊'");
  assert.equal(sqlLiteral(null), 'NULL');
  assert.equal(toUtcIso24Strict({ $date: '2026-12-01T10:00:00+07:00' }), '2026-12-01T03:00:00.000Z');
  const clean = sanitizeJsonValue({
    id: { $oid: '65a1b2c3d4e5f60718293a01' },
    ts: { $date: { $numberLong: '1766200000000' } },
    n: { $numberInt: '7' }, l: { $numberLong: '9001' }, d: { $numberDouble: '3.25' }, s: 'a\0b',
  });
  assert.deepEqual(clean, {
    id: '65a1b2c3d4e5f60718293a01', ts: '2025-12-20T03:06:40.000Z', n: 7, l: 9001, d: 3.25, s: 'ab',
  });
});

test('reads NDJSON & JSON array, preserves R2 imageUrl over sourceImageUrl, extracts 3 surfaces + legacy fallback', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'etl-read-'));
  try {
    const legacyDoc = makeBaseDoc({
      _id: '65a1b2c3d4e5f60718293a02', task: 'task2', status: undefined,
      title: 'Legacy essay question', prompt: 'Some people believe...',
      imageUrl: undefined, sourceImageUrl: undefined, writingGuide: undefined,
      collocationSuggestions: undefined, sampleEssayFrameworks: undefined, rawPayload: undefined,
      sampleEssay: { generatedAt: '2026-12-01T00:00:00Z', sections: [{ id: 's1', content: 'Old essay' }] },
    });
    const ndjsonPath = join(dir, 'q.ndjson');
    const jsonArrPath = join(dir, 'q.json');
    writeFileSync(ndjsonPath, `${JSON.stringify(makeBaseDoc())}\n\n${JSON.stringify(legacyDoc)}\n`, 'utf8');
    writeFileSync(jsonArrPath, JSON.stringify([makeBaseDoc(), legacyDoc]), 'utf8');

    const dsNdjson = transformQuestionsDataset(await readQuestionsFromFile(ndjsonPath), { seedIso: SEED_ISO });
    const dsArray = transformQuestionsDataset(await readQuestionsFromFile(jsonArrPath), { seedIso: SEED_ISO });
    assert.deepEqual(dsNdjson, dsArray);

    const q1 = dsNdjson.questions[0]!;
    assert.equal(q1.id, '65a1b2c3d4e5f60718293a01');
    assert.equal(q1.title, "Tiếng Việt O'Brien 📊");
    assert.equal(q1.sourceImageUrl, 'https://r2.writebuddy.test/writing-questions/clean.png');
    const meta1 = JSON.parse(q1.metaJson!) as Record<string, unknown>;
    assert.equal(meta1.sourceImageUrl, 'https://cms.youpass.vn/assets/11111111-2222-3333-4444-555555555555');
    assert.equal(meta1.imageUrl, 'https://r2.writebuddy.test/writing-questions/clean.png');
    assert.equal(q1.contentHash, computeParityContentHash({
      task: 'task1', type: 'bar chart', title: q1.title, prompt: q1.promptText,
      imageUrl: 'https://r2.writebuddy.test/writing-questions/clean.png',
      sourceImageUrl: 'https://cms.youpass.vn/assets/11111111-2222-3333-4444-555555555555',
      sourceUrl: 'https://youpass.vn/questions/1',
    }));

    const q2 = dsNdjson.questions[1]!;
    assert.equal(q2.status, 'draft');
    assert.equal(dsNdjson.surfaces.length, 4);
    assert.ok(dsNdjson.surfaces.some((s) => s.questionId === q1.id && s.surfaceType === 'writing_guide'));
    assert.ok(dsNdjson.surfaces.some((s) => s.questionId === q1.id && s.surfaceType === 'collocations' && s.version === '2026-08-15-v1'));
    assert.ok(dsNdjson.surfaces.some((s) => s.questionId === q1.id && s.surfaceType === 'sample_essay' && s.version === '2026-08-18-v2'));
    assert.ok(dsNdjson.surfaces.some((s) => s.questionId === q2.id && s.surfaceType === 'sample_essay' && s.version === 'legacy'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('blocks data: URI and enforces preflight row (>1.8MB) & inline raw_payload (>65KB) + offloadDir', () => {
  assert.throws(
    () => transformQuestionsDataset([makeBaseDoc({ imageUrl: 'data:image/png;base64,AAA' })], { seedIso: SEED_ISO }),
    /data: URI/,
  );
  const dir = mkdtempSync(join(tmpdir(), 'etl-preflight-'));
  try {
    const dsBigRaw = transformQuestionsDataset([makeBaseDoc({ rawPayload: { blob: 'x'.repeat(70_000) } })], { seedIso: SEED_ISO });
    const failRaw = runPreflightChecks(dsBigRaw);
    assert.equal(failRaw.ok, false);
    assert.equal(failRaw.violations[0]?.table, 'writing_question_raw_payloads');
    assert.throws(() => assertPreflightPassed(failRaw), /65000/);

    const passOffload = runPreflightChecks(dsBigRaw, { offloadDir: dir });
    assert.equal(passOffload.ok, true);
    assert.equal(passOffload.offloads.length, 1);
    assert.equal(dsBigRaw.rawPayloads[0]?.rawPayloadJson, null);
    assert.equal(dsBigRaw.rawPayloads[0]?.rawPayloadR2Key, 'etl-raw-payloads/65a1b2c3d4e5f60718293a01.json');
    assert.equal(existsSync(join(dir, 'etl-raw-payloads/65a1b2c3d4e5f60718293a01.json')), true);

    const hugeRowDs = transformQuestionsDataset([makeBaseDoc({ prompt: 'a'.repeat(1_850_000) })], { seedIso: SEED_ISO });
    const failRow = runPreflightChecks(hugeRowDs);
    assert.equal(failRow.ok, false);
    assert.equal(failRow.violations[0]?.table, 'writing_questions');

    const badUriDs = transformQuestionsDataset([makeBaseDoc()], { seedIso: SEED_ISO });
    badUriDs.questions[0]!.sourceImageUrl = 'DATA:image/jpeg;base64,1234';
    assert.equal(runPreflightChecks(badUriDs).ok, false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('sql-emitter obeys all D1 invariants and rejects >= 80,000 byte single statement', () => {
  const dir = mkdtempSync(join(tmpdir(), 'etl-emit-'));
  try {
    const ds = transformQuestionsDataset([makeBaseDoc()], { seedIso: SEED_ISO });
    const emitted = emitSqlChunks(ds, dir);
    assert.deepEqual(emitted.files.map((f) => f.filename), [
      '001-throttle-config.sql', '002-writing-questions-001.sql',
      '003-writing-question-surfaces-001.sql', '004-writing-question-raw-payloads-001.sql',
    ]);
    const forbidden = /\b(BEGIN|COMMIT|ROLLBACK|SAVEPOINT)\b|INSERT\s+OR\s+REPLACE/i;
    for (const file of emitted.files) {
      const content = readFileSync(file.filePath, 'utf8');
      const lines = content.trimEnd().split('\n');
      assert.equal(lines[0], PRAGMA_DEFER_FK_LINE);
      assert.equal(forbidden.test(content), false, `Forbidden SQL keyword in ${file.filename}`);
      for (const stmt of lines.slice(1)) assert.ok(Buffer.byteLength(stmt, 'utf8') < MAX_STATEMENT_BYTES);
    }
    assert.match(readFileSync(emitted.files[0]!.filePath, 'utf8'), /ON CONFLICT\(plan\) DO NOTHING;/);
    assert.throws(() => buildQuestionUpsertSql({ ...ds.questions[0]!, promptText: 'z'.repeat(81_000) }), /80000 B limit/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
