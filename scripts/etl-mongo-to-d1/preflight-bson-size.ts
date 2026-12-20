import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type {
  PreflightOffload,
  PreflightReport,
  PreflightViolation,
  QuestionsEtlDataset,
} from './types.ts';
import { utf8ByteLength } from './utf8-nfc-escape.ts';

export const MAX_ROW_BYTES = 1_800_000;
export const MAX_INLINE_RAW_PAYLOAD_BYTES = 65_000;
const DATA_URI_RE = /^\s*data:/i;

export interface PreflightOptions {
  offloadDir?: string;
  maxRowBytes?: number;
  maxInlineRawPayloadBytes?: number;
}

function measureRecordBytes(values: ReadonlyArray<string | number | null>): number {
  let total = 0;
  for (const val of values) {
    if (val === null) continue;
    total += typeof val === 'string' ? utf8ByteLength(val) : utf8ByteLength(String(val));
  }
  return total;
}

export function runPreflightChecks(
  dataset: QuestionsEtlDataset,
  options: PreflightOptions = {},
): PreflightReport {
  const maxRowBytes = options.maxRowBytes ?? MAX_ROW_BYTES;
  const maxInlineRawPayloadBytes = options.maxInlineRawPayloadBytes ?? MAX_INLINE_RAW_PAYLOAD_BYTES;
  const violations: PreflightViolation[] = [];
  const offloads: PreflightOffload[] = [];
  let checkedRows = 0;
  let observedMaxBytes = 0;

  const checkRowSize = (table: string, id: string, values: ReadonlyArray<string | number | null>) => {
    checkedRows += 1;
    const byteSize = measureRecordBytes(values);
    if (byteSize > observedMaxBytes) observedMaxBytes = byteSize;
    if (byteSize > maxRowBytes) {
      violations.push({
        table,
        id,
        byteSize,
        limit: maxRowBytes,
        reason: `Row UTF-8 size (${byteSize} B) exceeds D1 safety cap (${maxRowBytes} B)`,
      });
    }
  };

  for (const row of dataset.throttleConfigs) {
    checkRowSize('throttle_config', row.plan, [
      row.plan,
      row.dailySoftCap,
      row.enabled,
      row.updatedAt,
    ]);
  }

  for (const row of dataset.questions) {
    if (row.sourceImageUrl && DATA_URI_RE.test(row.sourceImageUrl)) {
      violations.push({
        table: 'writing_questions',
        id: row.id,
        byteSize: utf8ByteLength(row.sourceImageUrl),
        limit: 0,
        reason: 'data: URI is forbidden on writing_questions.source_image_url',
      });
    }
    checkRowSize('writing_questions', row.id, [
      row.id,
      row.contentHash,
      row.task,
      row.type,
      row.status,
      row.title,
      row.promptText,
      row.sourceUrl,
      row.sourceImageUrl,
      row.tagsJson,
      row.visualInventoryJson,
      row.metaJson,
      row.createdAt,
      row.updatedAt,
    ]);
  }

  for (const row of dataset.surfaces) {
    const surfaceId = `${row.questionId}:${row.surfaceType}:${row.version}`;
    checkRowSize('writing_question_surfaces', surfaceId, [
      row.questionId,
      row.surfaceType,
      row.version,
      row.sourceHash,
      row.generatedAt,
      row.payloadJson,
    ]);
  }

  for (const row of dataset.rawPayloads) {
    if (row.rawPayloadJson !== null) {
      const payloadBytes = utf8ByteLength(row.rawPayloadJson);
      if (payloadBytes > maxInlineRawPayloadBytes) {
        if (options.offloadDir) {
          const r2Key = `etl-raw-payloads/${row.questionId}.json`;
          const filePath = join(options.offloadDir, r2Key);
          mkdirSync(dirname(filePath), { recursive: true });
          writeFileSync(filePath, row.rawPayloadJson, 'utf8');
          row.rawPayloadJson = null;
          row.rawPayloadR2Key = r2Key;
          offloads.push({ questionId: row.questionId, r2Key, filePath, byteSize: payloadBytes });
        } else {
          violations.push({
            table: 'writing_question_raw_payloads',
            id: row.questionId,
            byteSize: payloadBytes,
            limit: maxInlineRawPayloadBytes,
            reason: `Inline raw_payload_json (${payloadBytes} B) exceeds ${maxInlineRawPayloadBytes} B (use --offload-dir)`,
          });
        }
      }
    }
    checkRowSize('writing_question_raw_payloads', row.questionId, [
      row.questionId,
      row.rawPayloadJson,
      row.rawPayloadR2Key,
      row.updatedAt,
    ]);
  }

  return {
    ok: violations.length === 0,
    checkedRows,
    maxRowBytes: observedMaxBytes,
    violations,
    offloads,
  };
}

export function assertPreflightPassed(report: PreflightReport): void {
  if (report.ok) return;
  const details = report.violations
    .map((v) => `${v.table}[${v.id}] (${v.byteSize} B): ${v.reason}`)
    .join('\n  - ');
  throw new Error(`Preflight failed with ${report.violations.length} violation(s):\n  - ${details}`);
}
