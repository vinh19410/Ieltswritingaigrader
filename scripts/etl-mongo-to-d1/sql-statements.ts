import type {
  D1QuestionRawPayloadRow,
  D1QuestionSurfaceRow,
  D1ThrottleConfigRow,
  D1WritingQuestionRow,
} from './types.ts';
import { sqlLiteral, utf8ByteLength } from './utf8-nfc-escape.ts';

export const MAX_STATEMENT_BYTES = 80_000;
export const MANAGED_CHUNK_RE = /^00[1-4]-.*\.sql$/;

export function assertStatementUnderLimit(table: string, rowId: string, stmt: string): string {
  const bytes = utf8ByteLength(stmt);
  if (bytes >= MAX_STATEMENT_BYTES) {
    throw new Error(
      `SQL statement for ${table}[${rowId}] is ${bytes} B (>= ${MAX_STATEMENT_BYTES} B limit)`,
    );
  }
  return stmt;
}

export function buildThrottleSeedSql(row: D1ThrottleConfigRow): string {
  return (
    `INSERT INTO throttle_config (plan, daily_soft_cap, enabled, updated_at) VALUES (` +
    `${sqlLiteral(row.plan)}, ${sqlLiteral(row.dailySoftCap)}, ${sqlLiteral(row.enabled)}, ` +
    `${sqlLiteral(row.updatedAt)}) ON CONFLICT(plan) DO NOTHING;`
  );
}

export function buildQuestionUpsertSql(row: D1WritingQuestionRow): string {
  return (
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
    `meta_json = excluded.meta_json, created_at = excluded.created_at, updated_at = excluded.updated_at;`
  );
}

export function buildSurfaceUpsertSql(row: D1QuestionSurfaceRow): string {
  return (
    `INSERT INTO writing_question_surfaces (` +
    `question_id, surface_type, version, source_hash, generated_at, payload_json) VALUES (` +
    `${sqlLiteral(row.questionId)}, ${sqlLiteral(row.surfaceType)}, ${sqlLiteral(row.version)}, ` +
    `${sqlLiteral(row.sourceHash)}, ${sqlLiteral(row.generatedAt)}, ${sqlLiteral(row.payloadJson)}) ` +
    `ON CONFLICT(question_id, surface_type, version) DO UPDATE SET ` +
    `source_hash = excluded.source_hash, generated_at = excluded.generated_at, ` +
    `payload_json = excluded.payload_json;`
  );
}

export function buildRawPayloadUpsertSql(row: D1QuestionRawPayloadRow): string {
  return (
    `INSERT INTO writing_question_raw_payloads (` +
    `question_id, raw_payload_json, raw_payload_r2_key, updated_at) VALUES (` +
    `${sqlLiteral(row.questionId)}, ${sqlLiteral(row.rawPayloadJson)}, ` +
    `${sqlLiteral(row.rawPayloadR2Key)}, ${sqlLiteral(row.updatedAt)}) ` +
    `ON CONFLICT(question_id) DO UPDATE SET ` +
    `raw_payload_json = excluded.raw_payload_json, ` +
    `raw_payload_r2_key = excluded.raw_payload_r2_key, updated_at = excluded.updated_at;`
  );
}
