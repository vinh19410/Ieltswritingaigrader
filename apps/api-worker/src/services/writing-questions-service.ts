import { and, desc, eq, sql, type SQL } from 'drizzle-orm';
import {
  writingQuestionsListResponseSchema,
  writingQuestionResponseSchema,
  type WritingQuestionResponse,
  type WritingQuestionsListResponse,
} from '@writebuddy/contracts';
import { writingQuestions, type WriteBuddyD1Db } from '@writebuddy/db-d1';
import type { Task1VisualInventory } from '@writebuddy/domain';

const PUBLIC_STATUS = 'published';
const ALLOWED_TASKS = new Set(['task1', 'task2']);
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;

export type WritingQuestionRow = typeof writingQuestions.$inferSelect;

export interface FindQuestionsParams {
  task?: string;
  type?: string;
  limit?: number;
  offset?: number;
}

function parseTagsJson(raw: string): string[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === 'string');
  } catch {
    return [];
  }
}

export function parseVisualInventoryJson(raw: string | null): Task1VisualInventory | undefined {
  if (!raw) return undefined;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed === 'object' && parsed !== null) {
      return parsed as Task1VisualInventory;
    }
    return undefined;
  } catch {
    return undefined;
  }
}

export function mapQuestionRowToResponse(row: WritingQuestionRow): WritingQuestionResponse {
  return writingQuestionResponseSchema.parse({
    id: row.id,
    task: row.task,
    type: row.type,
    title: row.title,
    prompt: row.promptText,
    ...(row.sourceImageUrl ? { imageUrl: row.sourceImageUrl } : {}),
    ...(row.sourceUrl ? { sourceUrl: row.sourceUrl } : {}),
    tags: parseTagsJson(row.tagsJson),
  });
}

export async function findPublishedQuestions(
  db: WriteBuddyD1Db,
  params: FindQuestionsParams,
): Promise<WritingQuestionsListResponse> {
  const rawLimit =
    typeof params.limit === 'number' && Number.isFinite(params.limit)
      ? Math.trunc(params.limit)
      : DEFAULT_LIMIT;
  const rawOffset =
    typeof params.offset === 'number' && Number.isFinite(params.offset)
      ? Math.trunc(params.offset)
      : 0;
  const limit = Math.min(Math.max(1, rawLimit), MAX_LIMIT);
  const offset = Math.max(0, rawOffset);

  const conditions: SQL[] = [eq(writingQuestions.status, PUBLIC_STATUS)];
  if (params.task && ALLOWED_TASKS.has(params.task)) {
    conditions.push(eq(writingQuestions.task, params.task));
  }
  if (params.type && params.type.trim().length > 0) {
    conditions.push(eq(writingQuestions.type, params.type.trim()));
  }

  const whereClause = and(...conditions);

  const [rows, countRows] = await db.batch([
    db
      .select()
      .from(writingQuestions)
      .where(whereClause)
      .orderBy(desc(writingQuestions.createdAt), desc(writingQuestions.id))
      .limit(limit)
      .offset(offset),
    db
      .select({ total: sql<number>`count(*)` })
      .from(writingQuestions)
      .where(whereClause),
  ]);

  return writingQuestionsListResponseSchema.parse({
    items: rows.map(mapQuestionRowToResponse),
    total: Number(countRows[0]?.total ?? 0),
  });
}

export async function findPublishedQuestionRow(
  db: WriteBuddyD1Db,
  id: string,
): Promise<WritingQuestionRow | null> {
  const rows = await db
    .select()
    .from(writingQuestions)
    .where(and(eq(writingQuestions.id, id), eq(writingQuestions.status, PUBLIC_STATUS)))
    .limit(1);
  return rows[0] ?? null;
}

export async function findPublishedQuestionById(
  db: WriteBuddyD1Db,
  id: string,
): Promise<WritingQuestionResponse | null> {
  const row = await findPublishedQuestionRow(db, id);
  return row ? mapQuestionRowToResponse(row) : null;
}
