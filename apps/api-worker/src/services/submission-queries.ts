import { and, desc, eq, sql } from 'drizzle-orm';
import { HTTPException } from 'hono/http-exception';
import type {
  PaginatedResponse,
  SubmissionDetail,
  SubmissionListItem,
} from '@writebuddy/contracts';
import {
  essays,
  gradingResults,
  gradingRewrites,
  type WriteBuddyD1Db,
} from '@writebuddy/db-d1';
import { mapGradingPayload } from './grading-payload-mapper';

export async function listSubmissionsForUser(
  db: WriteBuddyD1Db,
  userId: string,
  page: number,
  limit: number,
  questionId?: string,
): Promise<PaginatedResponse<SubmissionListItem>> {
  const safePage = Math.max(Math.trunc(Number.isFinite(page) ? page : 1), 1);
  const safeLimit = Math.min(Math.max(Math.trunc(Number.isFinite(limit) ? limit : 10), 1), 50);
  const offset = (safePage - 1) * safeLimit;

  const whereClause = questionId
    ? and(eq(essays.userId, userId), eq(essays.questionId, questionId))
    : eq(essays.userId, userId);

  const listQuery = db
    .select({
      id: essays.id,
      questionId: essays.questionId,
      questionSnippet: sql<string>`substr(${essays.question}, 1, 100)`,
      task: essays.task,
      type: essays.type,
      overallBand: sql<number>`COALESCE(${gradingResults.overallBand}, 0)`,
      taskResponse: sql<number>`COALESCE(${gradingResults.trBand}, 0)`,
      coherenceCohesion: sql<number>`COALESCE(${gradingResults.ccBand}, 0)`,
      lexicalResource: sql<number>`COALESCE(${gradingResults.lrBand}, 0)`,
      grammaticalRange: sql<number>`COALESCE(${gradingResults.grBand}, 0)`,
      wordCount: essays.wordCount,
      submittedAt: essays.submittedAt,
    })
    .from(essays)
    .leftJoin(gradingResults, eq(gradingResults.essayId, essays.id))
    .where(whereClause)
    .orderBy(desc(essays.submittedAt), desc(essays.id))
    .limit(safeLimit)
    .offset(offset);

  const countQuery = db
    .select({ total: sql<number>`COUNT(*)` })
    .from(essays)
    .where(whereClause);

  const [rows, countRows] = await db.batch([listQuery, countQuery]);
  const total = Number(countRows[0]?.total ?? 0);

  const items: SubmissionListItem[] = rows.map((row) => ({
    id: row.id,
    ...(row.questionId ? { questionId: row.questionId } : {}),
    questionSnippet: row.questionSnippet,
    task: row.task as SubmissionListItem['task'],
    type: row.type as SubmissionListItem['type'],
    overallBand: Number(row.overallBand),
    taskResponse: Number(row.taskResponse),
    coherenceCohesion: Number(row.coherenceCohesion),
    lexicalResource: Number(row.lexicalResource),
    grammaticalRange: Number(row.grammaticalRange),
    wordCount: row.wordCount,
    submittedAt: row.submittedAt,
  }));

  return {
    items,
    total,
    page: safePage,
    limit: safeLimit,
    totalPages: Math.ceil(total / safeLimit),
  };
}

export async function getSubmissionForUser(
  db: WriteBuddyD1Db,
  userId: string,
  submissionId: string,
): Promise<SubmissionDetail> {
  const essayRows = await db
    .select()
    .from(essays)
    .where(and(eq(essays.id, submissionId), eq(essays.userId, userId)))
    .limit(1);

  const essay = essayRows[0];
  if (!essay) {
    throw new HTTPException(404, { message: 'Submission not found' });
  }

  const [gradingRows, rewriteRows] = await db.batch([
    db.select().from(gradingResults).where(eq(gradingResults.essayId, essay.id)).limit(1),
    db.select().from(gradingRewrites).where(eq(gradingRewrites.essayId, essay.id)).limit(1),
  ]);

  const gradingRow = gradingRows[0];
  const rewriteRow = rewriteRows[0];

  return {
    id: essay.id,
    essay: {
      content: essay.content,
      question: essay.question,
      task: essay.task as 'task1' | 'task2',
      type: essay.type as SubmissionDetail['essay']['type'],
      ...(essay.questionId ? { questionId: essay.questionId } : {}),
    },
    wordCount: essay.wordCount,
    submittedAt: essay.submittedAt,
    gradingResult: mapGradingPayload(gradingRow, rewriteRow, {
      fallbackWordCount: essay.wordCount,
      submissionId: essay.id,
    }) as SubmissionDetail['gradingResult'],
    gradedAt: gradingRow?.gradedAt ?? null,
  };
}
