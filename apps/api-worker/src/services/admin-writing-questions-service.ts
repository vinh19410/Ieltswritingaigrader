import { and, desc, eq, ne, sql, type SQL } from 'drizzle-orm';
import { HTTPException } from 'hono/http-exception';
import type {
  AdminWritingQuestionResponse,
  AdminWritingQuestionsListQuery,
  AdminWritingQuestionsListResponse,
  WritingQuestionStatus,
} from '@writebuddy/contracts';
import { toUtcIso24, writingQuestions, type WriteBuddyD1Db } from '@writebuddy/db-d1';
import {
  countSubmissionsByQuestionIds,
  loadSurfacesByQuestionIds,
  mapAdminQuestionRow,
} from './admin-writing-questions-helpers';
import { findQuestionRowById } from './writing-questions-service';

export { createAdminQuestion, updateAdminQuestion } from './admin-writing-questions-mutations';

const NOT_FOUND_MESSAGE = 'Writing question not found';

function escapeLikePattern(value: string): string {
  return value.replaceAll('\\', '\\\\').replaceAll('%', '\\%').replaceAll('_', '\\_');
}

export async function listAdminQuestions(
  db: WriteBuddyD1Db,
  query: AdminWritingQuestionsListQuery,
): Promise<AdminWritingQuestionsListResponse> {
  const conditions: SQL[] = [
    query.status
      ? eq(writingQuestions.status, query.status)
      : ne(writingQuestions.status, 'archived'),
  ];
  if (query.task) conditions.push(eq(writingQuestions.task, query.task));
  if (query.type) conditions.push(eq(writingQuestions.type, query.type));
  if (query.search) {
    const pattern = `%${escapeLikePattern(query.search.toLowerCase())}%`;
    conditions.push(sql`lower(${writingQuestions.title}) LIKE ${pattern} ESCAPE '\\'`);
  }

  const whereClause = and(...conditions);
  const offset = (query.page - 1) * query.limit;

  const [rows, countRows] = await db.batch([
    db
      .select()
      .from(writingQuestions)
      .where(whereClause)
      .orderBy(desc(writingQuestions.createdAt), desc(writingQuestions.id))
      .limit(query.limit)
      .offset(offset),
    db
      .select({ total: sql<number>`COUNT(*)` })
      .from(writingQuestions)
      .where(whereClause),
  ]);

  const ids = rows.map((row) => row.id);
  const [surfaceMap, submissionCounts] = await Promise.all([
    loadSurfacesByQuestionIds(db, ids),
    countSubmissionsByQuestionIds(db, ids),
  ]);

  return {
    items: rows.map((row) => ({
      ...mapAdminQuestionRow(row, surfaceMap.get(row.id) ?? []),
      submissionCount: submissionCounts.get(row.id) ?? 0,
    })),
    total: Number(countRows[0]?.total ?? 0),
  };
}

export async function getAdminQuestionById(
  db: WriteBuddyD1Db,
  id: string,
): Promise<AdminWritingQuestionResponse> {
  const row = await findQuestionRowById(db, id);
  if (!row) throw new HTTPException(404, { message: NOT_FOUND_MESSAGE });
  const surfaceMap = await loadSurfacesByQuestionIds(db, [id]);
  return mapAdminQuestionRow(row, surfaceMap.get(id) ?? []);
}

export async function setAdminQuestionStatus(
  db: WriteBuddyD1Db,
  id: string,
  status: WritingQuestionStatus,
  now: Date = new Date(),
): Promise<AdminWritingQuestionResponse> {
  const rows = await db
    .update(writingQuestions)
    .set({ status, updatedAt: toUtcIso24(now) })
    .where(eq(writingQuestions.id, id))
    .returning();
  const updated = rows[0];
  if (!updated) throw new HTTPException(404, { message: NOT_FOUND_MESSAGE });

  const surfaceMap = await loadSurfacesByQuestionIds(db, [id]);
  return mapAdminQuestionRow(updated, surfaceMap.get(id) ?? []);
}

export async function bulkSetAdminQuestionStatus(
  db: WriteBuddyD1Db,
  ids: string[],
  status: WritingQuestionStatus,
  now: Date = new Date(),
): Promise<{ matchedCount: number }> {
  if (ids.length === 0) return { matchedCount: 0 };
  const nowIso = toUtcIso24(now);

  const updatedRows = await db.all<{ id: string }>(sql`
    UPDATE writing_questions
    SET status = ${status}, updated_at = ${nowIso}
    WHERE id IN (SELECT value FROM json_each(${JSON.stringify(ids)}))
    RETURNING id
  `);

  return { matchedCount: updatedRows.length };
}
