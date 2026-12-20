import { createHash } from 'node:crypto';
import { sql } from 'drizzle-orm';
import type {
  AdminWritingQuestionResponse,
  WritingQuestionStatus,
} from '@writebuddy/contracts';
import type { WriteBuddyD1Db } from '@writebuddy/db-d1';
import type { SurfaceRow } from './learning-content-ai';
import type { WritingQuestionRow } from './writing-questions-service';
import { computeAdminSurfaceFlags } from './admin-learning-content-helpers';

const YOUPASS_ASSET_URL_PATTERN =
  /^https?:\/\/cms\.youpass\.vn\/assets\/([a-f0-9-]{36})\/?$/;

export interface QuestionMeta {
  difficulty?: string;
  sampleAnswer?: string;
  sourceName?: string;
  sourceImageUrl?: string;
  imageUrl?: string;
  [key: string]: unknown;
}

export function parseYoupassAssetId(url: string): string | null {
  const match = YOUPASS_ASSET_URL_PATTERN.exec(url);
  return match ? match[1] : null;
}

export function generateObjectIdHex(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function normalizeHashText(value: string | undefined): string {
  return value?.replace(/\s+/g, ' ').trim() ?? '';
}

/**
 * Parity SHA-256 content hash matching legacy importer without importing it.
 * Hashes `sourceImageUrl ?? imageUrl` so R2 rewrites keep hash anchors stable.
 */
export function computeWritingQuestionContentHash(input: {
  task: 'task1' | 'task2';
  type: string;
  title: string;
  prompt: string;
  imageUrl?: string;
  sourceImageUrl?: string;
  sourceUrl?: string;
}): string {
  const hashInput = {
    imageUrl: normalizeHashText(input.sourceImageUrl ?? input.imageUrl),
    prompt: normalizeHashText(input.prompt),
    sourceUrl: normalizeHashText(input.sourceUrl),
    task: input.task,
    title: normalizeHashText(input.title),
    type: normalizeHashText(input.type),
  };
  return createHash('sha256').update(JSON.stringify(hashInput)).digest('hex');
}

export function parseQuestionMeta(raw: string | null): QuestionMeta {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
      ? { ...(parsed as QuestionMeta) }
      : {};
  } catch {
    return {};
  }
}

export function serializeQuestionMeta(meta: QuestionMeta): string | null {
  const cleaned: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(meta)) {
    if (v !== undefined) cleaned[k] = v;
  }
  return Object.keys(cleaned).length > 0 ? JSON.stringify(cleaned) : null;
}

export function parseTagsJson(raw: string): string[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string')
      : [];
  } catch {
    return [];
  }
}

export function mapAdminQuestionRow(
  row: WritingQuestionRow,
  surfaces: SurfaceRow[],
): AdminWritingQuestionResponse {
  const meta = parseQuestionMeta(row.metaJson);
  const difficulty = typeof meta.difficulty === 'string' && meta.difficulty ? meta.difficulty : undefined;
  const sampleAnswer =
    typeof meta.sampleAnswer === 'string' && meta.sampleAnswer ? meta.sampleAnswer : undefined;
  const sourceName = typeof meta.sourceName === 'string' && meta.sourceName ? meta.sourceName : undefined;

  return {
    id: row.id,
    task: row.task as 'task1' | 'task2',
    type: row.type,
    title: row.title,
    prompt: row.promptText,
    ...(row.sourceImageUrl ? { imageUrl: row.sourceImageUrl } : {}),
    ...(row.sourceUrl ? { sourceUrl: row.sourceUrl } : {}),
    tags: parseTagsJson(row.tagsJson),
    status: row.status as WritingQuestionStatus,
    ...(difficulty ? { difficulty } : {}),
    ...(sampleAnswer ? { sampleAnswer } : {}),
    ...(sourceName ? { sourceName } : {}),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    ...computeAdminSurfaceFlags(row, surfaces),
  };
}

interface SurfaceSqlRow {
  question_id: string;
  surface_type: string;
  version: string;
  source_hash: string;
  generated_at: string;
  payload_json: string;
}

interface SubmissionCountSqlRow {
  question_id: string;
  cnt: number;
}

export async function loadSurfacesByQuestionIds(
  db: WriteBuddyD1Db,
  questionIds: string[],
): Promise<Map<string, SurfaceRow[]>> {
  const map = new Map<string, SurfaceRow[]>();
  if (questionIds.length === 0) return map;

  const rows = await db.all<SurfaceSqlRow>(sql`
    SELECT s.question_id, s.surface_type, s.version, s.source_hash, s.generated_at, s.payload_json
    FROM writing_question_surfaces s
    INNER JOIN json_each(${JSON.stringify(questionIds)}) f ON f.value = s.question_id
  `);

  for (const row of rows) {
    const list = map.get(row.question_id) ?? [];
    list.push({
      questionId: row.question_id,
      surfaceType: row.surface_type,
      version: row.version,
      sourceHash: row.source_hash,
      generatedAt: row.generated_at,
      payloadJson: row.payload_json,
    });
    map.set(row.question_id, list);
  }
  return map;
}

export async function countSubmissionsByQuestionIds(
  db: WriteBuddyD1Db,
  questionIds: string[],
): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  if (questionIds.length === 0) return map;

  const rows = await db.all<SubmissionCountSqlRow>(sql`
    SELECT e.question_id, COUNT(*) AS cnt
    FROM essays e
    INNER JOIN json_each(${JSON.stringify(questionIds)}) f ON f.value = e.question_id
    GROUP BY e.question_id
  `);

  for (const row of rows) {
    map.set(row.question_id, Number(row.cnt));
  }
  return map;
}
