import { mkdirSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type {
  D1QuestionRawPayloadRow,
  D1QuestionSurfaceRow,
  D1ThrottleConfigRow,
  D1WritingQuestionRow,
  QuestionsEtlDataset,
} from './types.ts';
import { sqlLiteral, utf8ByteLength } from './utf8-nfc-escape.ts';

export const DEFAULT_CHUNK_CAP_BYTES = 5_000_000;
export const MAX_STATEMENT_BYTES = 80_000;
export const PRAGMA_DEFER_FK_LINE = 'PRAGMA defer_foreign_keys = ON;';
const MANAGED_CHUNK_RE = /^00[1-4]-.*\.sql$/;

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

function assertStmtUnderLimit(table: string, rowId: string, stmt: string): string {
  const bytes = utf8ByteLength(stmt);
  if (bytes >= MAX_STATEMENT_BYTES) {
    throw new Error(
      `SQL statement for ${table}[${rowId}] is ${bytes} B (>= ${MAX_STATEMENT_BYTES} B limit)`,
    );
  }
  return stmt;
}

export function buildThrottleConfigSql(row: D1ThrottleConfigRow): string {
  const stmt =
    `INSERT INTO throttle_config (plan, daily_soft_cap, enabled, updated_at) VALUES (` +
    `${sqlLiteral(row.plan)}, ${sqlLiteral(row.dailySoftCap)}, ${sqlLiteral(row.enabled)}, ` +
    `${sqlLiteral(row.updatedAt)}) ON CONFLICT(plan) DO NOTHING;`;
  return assertStmtUnderLimit('throttle_config', row.plan, stmt);
}

export function buildQuestionUpsertSql(row: D1WritingQuestionRow): string {
  const stmt =
    `INSERT INTO writing_questions (` +
    `id, content_hash, task, type, status, title, prompt_text, source_url, source_image_url, ` +
    `tags_json, visual_inventory_json, meta_json, created_at, updated_at) VALUES (` +
    `${sqlLiteral(row.id)}, ${sqlLiteral(row.contentHash)}, ${sqlLiteral(row.task)}, ` +
    `${sqlLiteral(row.type)}, ${sqlLiteral(row.status)}, ${sqlLiteral(row.title)}, ` +
    `${sqlLiteral(row.promptText)}, ${sqlLiteral(row.sourceUrl)}, ${sqlLiteral(row.sourceImageUrl)}, ` +
    `${sqlLiteral(row.tagsJson)}, ${sqlLiteral(row.visualInventoryJson)}, ${sqlLiteral(row.metaJson)}, ` +
    `${sqlLiteral(row.createdAt)}, ${sqlLiteral(row.updatedAt)}) ON CONFLICT(id) DO UPDATE SET ` +
    `content_hash = excluded.content_hash, task = excluded.task, type = excluded.type, ` +
    `status = excluded.status, title = excluded.title, prompt_text = excluded.prompt_text, ` +
    `source_url = excluded.source_url, source_image_url = excluded.source_image_url, ` +
    `tags_json = excluded.tags_json, visual_inventory_json = excluded.visual_inventory_json, ` +
    `meta_json = excluded.meta_json, created_at = excluded.created_at, updated_at = excluded.updated_at;`;
  return assertStmtUnderLimit('writing_questions', row.id, stmt);
}

export function buildSurfaceUpsertSql(row: D1QuestionSurfaceRow): string {
  const stmt =
    `INSERT INTO writing_question_surfaces (` +
    `question_id, surface_type, version, source_hash, generated_at, payload_json) VALUES (` +
    `${sqlLiteral(row.questionId)}, ${sqlLiteral(row.surfaceType)}, ${sqlLiteral(row.version)}, ` +
    `${sqlLiteral(row.sourceHash)}, ${sqlLiteral(row.generatedAt)}, ${sqlLiteral(row.payloadJson)}) ` +
    `ON CONFLICT(question_id, surface_type, version) DO UPDATE SET ` +
    `source_hash = excluded.source_hash, generated_at = excluded.generated_at, ` +
    `payload_json = excluded.payload_json;`;
  return assertStmtUnderLimit(
    'writing_question_surfaces',
    `${row.questionId}:${row.surfaceType}:${row.version}`,
    stmt,
  );
}

export function buildRawPayloadUpsertSql(row: D1QuestionRawPayloadRow): string {
  const stmt =
    `INSERT INTO writing_question_raw_payloads (` +
    `question_id, raw_payload_json, raw_payload_r2_key, updated_at) VALUES (` +
    `${sqlLiteral(row.questionId)}, ${sqlLiteral(row.rawPayloadJson)}, ` +
    `${sqlLiteral(row.rawPayloadR2Key)}, ${sqlLiteral(row.updatedAt)}) ` +
    `ON CONFLICT(question_id) DO UPDATE SET ` +
    `raw_payload_json = excluded.raw_payload_json, ` +
    `raw_payload_r2_key = excluded.raw_payload_r2_key, updated_at = excluded.updated_at;`;
  return assertStmtUnderLimit('writing_question_raw_payloads', row.questionId, stmt);
}

function writeChunkedFiles(
  outDir: string,
  prefix: string,
  statements: string[],
  chunkCapBytes: number,
  singleFilename?: string,
): EmittedSqlFile[] {
  if (statements.length === 0) return [];
  const header = `${PRAGMA_DEFER_FK_LINE}\n`;
  const headerBytes = utf8ByteLength(header);
  if (chunkCapBytes <= headerBytes + 64) {
    throw new RangeError(`chunkCapBytes (${chunkCapBytes}) is too small`);
  }

  const emitted: EmittedSqlFile[] = [];
  let partIndex = 1;
  let buf = header;
  let bufBytes = headerBytes;
  let stmtCount = 0;

  const flush = () => {
    if (stmtCount === 0) return;
    const filename = singleFilename && partIndex === 1
      ? singleFilename
      : `${prefix}-${String(partIndex).padStart(3, '0')}.sql`;
    const filePath = join(outDir, filename);
    writeFileSync(filePath, buf, 'utf8');
    emitted.push({ filename, filePath, statementCount: stmtCount, byteSize: bufBytes });
    partIndex += 1;
    buf = header;
    bufBytes = headerBytes;
    stmtCount = 0;
  };

  for (const stmt of statements) {
    const line = `${stmt}\n`;
    const lineBytes = utf8ByteLength(line);
    if (stmtCount > 0 && bufBytes + lineBytes > chunkCapBytes) {
      flush();
    }
    buf += line;
    bufBytes += lineBytes;
    stmtCount += 1;
  }
  flush();
  return emitted;
}

export function emitSqlChunks(
  dataset: QuestionsEtlDataset,
  outDir: string,
  options?: { chunkCapBytes?: number },
): EmitSqlResult {
  const chunkCapBytes = options?.chunkCapBytes ?? DEFAULT_CHUNK_CAP_BYTES;
  mkdirSync(outDir, { recursive: true });
  for (const existing of readdirSync(outDir)) {
    if (MANAGED_CHUNK_RE.test(existing)) unlinkSync(join(outDir, existing));
  }

  const files: EmittedSqlFile[] = [
    ...writeChunkedFiles(
      outDir,
      '001-throttle-config',
      dataset.throttleConfigs.map(buildThrottleConfigSql),
      chunkCapBytes,
      '001-throttle-config.sql',
    ),
    ...writeChunkedFiles(
      outDir,
      '002-writing-questions',
      dataset.questions.map(buildQuestionUpsertSql),
      chunkCapBytes,
    ),
    ...writeChunkedFiles(
      outDir,
      '003-writing-question-surfaces',
      dataset.surfaces.map(buildSurfaceUpsertSql),
      chunkCapBytes,
    ),
    ...writeChunkedFiles(
      outDir,
      '004-writing-question-raw-payloads',
      dataset.rawPayloads.map(buildRawPayloadUpsertSql),
      chunkCapBytes,
    ),
  ];

  return {
    outDir,
    files,
    totalStatements: files.reduce((sum, f) => sum + f.statementCount, 0),
    totalBytes: files.reduce((sum, f) => sum + f.byteSize, 0),
  };
}
