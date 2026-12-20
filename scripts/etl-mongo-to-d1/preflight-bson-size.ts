import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve, sep } from 'node:path';
import {
  buildQuestionUpsertSql,
  buildRawPayloadUpsertSql,
  buildSurfaceUpsertSql,
  buildThrottleSeedSql,
  MAX_STATEMENT_BYTES,
} from './sql-statements.ts';
import type {
  D1QuestionRawPayloadRow,
  D1WritingQuestionRow,
  PreflightOffload,
  PreflightReport,
  PreflightViolation,
  QuestionsEtlDataset,
} from './types.ts';
import { isPlainRecord, utf8ByteLength } from './utf8-nfc-escape.ts';

export const MAX_ROW_BYTES = 1_800_000;
export const MAX_INLINE_RAW_PAYLOAD_BYTES = 65_000;
const DATA_URI_RE = /^\s*data:/i;
const HEX_24_RE = /^[0-9a-fA-F]{24}$/;

export interface PreflightOptions {
  offloadDir?: string;
  writeOffloadFiles?: boolean;
  maxRowBytes?: number;
  maxInlineRawPayloadBytes?: number;
}

function measureRecordBytes(values: ReadonlyArray<string | number | null>): number {
  let total = 0;
  for (const val of values) {
    if (val !== null) total += utf8ByteLength(typeof val === 'string' ? val : String(val));
  }
  return total;
}

function checkQuestionMediaUris(row: D1WritingQuestionRow, violations: PreflightViolation[]): void {
  const pushUri = (byteSize: number, reason: string) =>
    violations.push({ table: 'writing_questions', id: row.id, byteSize, limit: 0, reason });

  if (row.sourceImageUrl && DATA_URI_RE.test(row.sourceImageUrl)) {
    pushUri(utf8ByteLength(row.sourceImageUrl), 'data: URI is forbidden on writing_questions.source_image_url');
  }
  if (row.metaJson === null) return;
  let parsed: unknown;
  try {
    parsed = JSON.parse(row.metaJson);
  } catch {
    pushUri(utf8ByteLength(row.metaJson), 'Invalid JSON in writing_questions.meta_json');
    return;
  }
  if (!isPlainRecord(parsed)) return;
  for (const field of ['imageUrl', 'sourceImageUrl'] as const) {
    const val = parsed[field];
    if (typeof val === 'string' && DATA_URI_RE.test(val)) {
      pushUri(utf8ByteLength(val), `data: URI is forbidden on writing_questions.meta_json.${field}`);
    }
  }
}

function offloadRawPayload(
  row: D1QuestionRawPayloadRow,
  payloadBytes: number,
  stmtBytes: number,
  maxInline: number,
  writeOffloadFiles: boolean,
  offloadDir: string | undefined,
  violations: PreflightViolation[],
  offloads: PreflightOffload[],
): boolean {
  const table = 'writing_question_raw_payloads';
  if (!HEX_24_RE.test(row.questionId)) {
    violations.push({
      table, id: row.questionId, byteSize: payloadBytes, limit: 24,
      reason: `Invalid 24-hex questionId for R2 offload: ${row.questionId}`,
    });
    return false;
  }
  const r2Key = `etl-raw-payloads/${row.questionId}.json`;
  if (!writeOffloadFiles) {
    row.rawPayloadJson = null;
    row.rawPayloadR2Key = r2Key;
    offloads.push({ questionId: row.questionId, r2Key, filePath: '', byteSize: payloadBytes });
    return true;
  }
  if (!offloadDir) {
    violations.push({
      table, id: row.questionId, byteSize: payloadBytes, limit: maxInline,
      reason: `Inline raw_payload_json (${payloadBytes} B, SQL ${stmtBytes} B) exceeds ${maxInline} B / ${MAX_STATEMENT_BYTES} B (use --offload-dir)`,
    });
    return false;
  }
  const baseDir = resolve(offloadDir);
  const prefix = baseDir.endsWith(sep) ? baseDir : `${baseDir}${sep}`;
  const filePath = resolve(baseDir, r2Key);
  if (!filePath.startsWith(prefix)) {
    violations.push({
      table, id: row.questionId, byteSize: payloadBytes, limit: maxInline,
      reason: `Offload path escapes offloadDir: ${filePath}`,
    });
    return false;
  }
  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, row.rawPayloadJson!, 'utf8');
  row.rawPayloadJson = null;
  row.rawPayloadR2Key = r2Key;
  offloads.push({ questionId: row.questionId, r2Key, filePath, byteSize: payloadBytes });
  return true;
}

export function runPreflightChecks(
  dataset: QuestionsEtlDataset,
  options: PreflightOptions = {},
): PreflightReport {
  const maxRowBytes = options.maxRowBytes ?? MAX_ROW_BYTES;
  const maxInline = options.maxInlineRawPayloadBytes ?? MAX_INLINE_RAW_PAYLOAD_BYTES;
  const writeOffloadFiles = options.writeOffloadFiles ?? true;
  const violations: PreflightViolation[] = [];
  const offloads: PreflightOffload[] = [];
  let checkedRows = 0;
  let observedMaxBytes = 0;

  const checkRowAndStmt = (
    table: string, id: string, values: ReadonlyArray<string | number | null>, stmt: string | null,
  ) => {
    checkedRows += 1;
    const byteSize = measureRecordBytes(values);
    if (byteSize > observedMaxBytes) observedMaxBytes = byteSize;
    if (byteSize > maxRowBytes) {
      violations.push({
        table, id, byteSize, limit: maxRowBytes,
        reason: `Row UTF-8 size (${byteSize} B) exceeds D1 safety cap (${maxRowBytes} B)`,
      });
    }
    if (stmt !== null) {
      const stmtBytes = utf8ByteLength(stmt);
      if (stmtBytes >= MAX_STATEMENT_BYTES) {
        violations.push({
          table, id, byteSize: stmtBytes, limit: MAX_STATEMENT_BYTES,
          reason: `SQL statement UTF-8 size (${stmtBytes} B) >= ${MAX_STATEMENT_BYTES} B limit`,
        });
      }
    }
  };

  for (const r of dataset.throttleConfigs) {
    checkRowAndStmt('throttle_config', r.plan, [r.plan, r.dailySoftCap, r.enabled, r.updatedAt], buildThrottleSeedSql(r));
  }
  for (const r of dataset.questions) {
    checkQuestionMediaUris(r, violations);
    checkRowAndStmt(
      'writing_questions', r.id,
      [r.id, r.contentHash, r.task, r.type, r.status, r.title, r.promptText, r.sourceUrl,
        r.sourceImageUrl, r.tagsJson, r.visualInventoryJson, r.metaJson, r.createdAt, r.updatedAt],
      buildQuestionUpsertSql(r),
    );
  }
  for (const r of dataset.surfaces) {
    const sid = `${r.questionId}:${r.surfaceType}:${r.version}`;
    checkRowAndStmt(
      'writing_question_surfaces', sid,
      [r.questionId, r.surfaceType, r.version, r.sourceHash, r.generatedAt, r.payloadJson],
      buildSurfaceUpsertSql(r),
    );
  }
  for (const r of dataset.rawPayloads) {
    let offloadFailed = false;
    if (r.rawPayloadJson !== null) {
      const payloadBytes = utf8ByteLength(r.rawPayloadJson);
      const stmtBytes = utf8ByteLength(buildRawPayloadUpsertSql(r));
      if (payloadBytes > maxInline || stmtBytes >= MAX_STATEMENT_BYTES) {
        offloadFailed = !offloadRawPayload(
          r, payloadBytes, stmtBytes, maxInline, writeOffloadFiles, options.offloadDir, violations, offloads,
        );
      }
    }
    checkRowAndStmt(
      'writing_question_raw_payloads', r.questionId,
      [r.questionId, r.rawPayloadJson, r.rawPayloadR2Key, r.updatedAt],
      offloadFailed ? null : buildRawPayloadUpsertSql(r),
    );
  }

  return { ok: violations.length === 0, checkedRows, maxRowBytes: observedMaxBytes, violations, offloads };
}

export function assertPreflightPassed(report: PreflightReport): void {
  if (report.ok) return;
  const details = report.violations.map((v) => `${v.table}[${v.id}] (${v.byteSize} B): ${v.reason}`).join('\n  - ');
  throw new Error(`Preflight failed with ${report.violations.length} violation(s):\n  - ${details}`);
}
