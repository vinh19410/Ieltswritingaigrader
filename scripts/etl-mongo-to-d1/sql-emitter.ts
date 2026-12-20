import { existsSync, mkdirSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  assertStatementUnderLimit,
  buildQuestionUpsertSql as rawBuildQuestionUpsertSql,
  buildRawPayloadUpsertSql as rawBuildRawPayloadUpsertSql,
  buildSurfaceUpsertSql as rawBuildSurfaceUpsertSql,
  buildThrottleSeedSql as rawBuildThrottleSeedSql,
  MANAGED_CHUNK_RE,
  MAX_STATEMENT_BYTES,
} from './sql-statements.ts';
import type {
  D1QuestionRawPayloadRow,
  D1QuestionSurfaceRow,
  D1ThrottleConfigRow,
  D1WritingQuestionRow,
  QuestionsEtlDataset,
} from './types.ts';
import { utf8ByteLength } from './utf8-nfc-escape.ts';

export { MANAGED_CHUNK_RE, MAX_STATEMENT_BYTES };
export const DEFAULT_CHUNK_CAP_BYTES = 5_000_000;
export const PRAGMA_DEFER_FK_LINE = 'PRAGMA defer_foreign_keys = ON;';

export interface EmittedSqlFile {
  filename: string;
  filePath: string;
  statementCount: number;
  byteSize: number;
}

export interface EmitSqlResult {
  outDir: string;
  files: EmittedSqlFile[];
  totalStatements: number;
  totalBytes: number;
}

interface PlannedSqlFile extends EmittedSqlFile {
  content: string;
}

export function buildThrottleConfigSql(row: D1ThrottleConfigRow): string {
  return assertStatementUnderLimit('throttle_config', row.plan, rawBuildThrottleSeedSql(row));
}

export function buildQuestionUpsertSql(row: D1WritingQuestionRow): string {
  return assertStatementUnderLimit('writing_questions', row.id, rawBuildQuestionUpsertSql(row));
}

export function buildSurfaceUpsertSql(row: D1QuestionSurfaceRow): string {
  const id = `${row.questionId}:${row.surfaceType}:${row.version}`;
  return assertStatementUnderLimit('writing_question_surfaces', id, rawBuildSurfaceUpsertSql(row));
}

export function buildRawPayloadUpsertSql(row: D1QuestionRawPayloadRow): string {
  return assertStatementUnderLimit(
    'writing_question_raw_payloads',
    row.questionId,
    rawBuildRawPayloadUpsertSql(row),
  );
}

function planChunkedFiles(
  outDir: string,
  prefix: string,
  statements: string[],
  chunkCapBytes: number,
  singleFilename?: string,
): PlannedSqlFile[] {
  if (statements.length === 0) return [];
  const header = `${PRAGMA_DEFER_FK_LINE}\n`;
  const headerBytes = utf8ByteLength(header);
  if (chunkCapBytes <= headerBytes + 64) {
    throw new RangeError(`chunkCapBytes (${chunkCapBytes}) is too small`);
  }

  const planned: PlannedSqlFile[] = [];
  let partIndex = 1;
  let buf = header;
  let bufBytes = headerBytes;
  let stmtCount = 0;

  const flush = () => {
    if (stmtCount === 0) return;
    const filename = singleFilename && partIndex === 1
      ? singleFilename
      : `${prefix}-${String(partIndex).padStart(3, '0')}.sql`;
    planned.push({
      filename,
      filePath: join(outDir, filename),
      content: buf,
      statementCount: stmtCount,
      byteSize: bufBytes,
    });
    partIndex += 1;
    buf = header;
    bufBytes = headerBytes;
    stmtCount = 0;
  };

  for (const stmt of statements) {
    const line = `${stmt}\n`;
    const lineBytes = utf8ByteLength(line);
    if (stmtCount > 0 && bufBytes + lineBytes > chunkCapBytes) flush();
    buf += line;
    bufBytes += lineBytes;
    stmtCount += 1;
  }
  flush();
  return planned;
}

function cleanManagedChunks(outDir: string): void {
  if (!existsSync(outDir)) return;
  for (const existing of readdirSync(outDir)) {
    if (MANAGED_CHUNK_RE.test(existing)) unlinkSync(join(outDir, existing));
  }
}

export function emitSqlChunks(
  dataset: QuestionsEtlDataset,
  outDir: string,
  options?: { chunkCapBytes?: number },
): EmitSqlResult {
  const chunkCapBytes = options?.chunkCapBytes ?? DEFAULT_CHUNK_CAP_BYTES;
  // Build and validate all statements and chunks in memory BEFORE touching outDir
  const planned: PlannedSqlFile[] = [
    ...planChunkedFiles(
      outDir,
      '001-throttle-config',
      dataset.throttleConfigs.map(buildThrottleConfigSql),
      chunkCapBytes,
      '001-throttle-config.sql',
    ),
    ...planChunkedFiles(
      outDir,
      '002-writing-questions',
      dataset.questions.map(buildQuestionUpsertSql),
      chunkCapBytes,
    ),
    ...planChunkedFiles(
      outDir,
      '003-writing-question-surfaces',
      dataset.surfaces.map(buildSurfaceUpsertSql),
      chunkCapBytes,
    ),
    ...planChunkedFiles(
      outDir,
      '004-writing-question-raw-payloads',
      dataset.rawPayloads.map(buildRawPayloadUpsertSql),
      chunkCapBytes,
    ),
  ];

  mkdirSync(outDir, { recursive: true });
  cleanManagedChunks(outDir);
  const files: EmittedSqlFile[] = planned.map(({ content, ...meta }) => {
    writeFileSync(meta.filePath, content, 'utf8');
    return meta;
  });

  return {
    outDir,
    files,
    totalStatements: files.reduce((sum, f) => sum + f.statementCount, 0),
    totalBytes: files.reduce((sum, f) => sum + f.byteSize, 0),
  };
}
