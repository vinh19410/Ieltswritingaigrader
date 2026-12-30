import { and, asc, eq, gt, sql } from 'drizzle-orm';
import { HTTPException } from 'hono/http-exception';
import {
  getLearnItemLesson,
  isLearnStepDone,
  isLearnStepUnlocked,
  learnModuleStateSchema,
  type CompleteLearnLessonRequest,
  type LearnLessonId,
  type LearnModuleState,
} from '@writebuddy/contracts';
import {
  learnAnswers,
  learnDrafts,
  learnLessons,
  learnReminders,
  toUtcIso24,
  type WriteBuddyD1Db,
} from '@writebuddy/db-d1';
import {
  isLearnDraftAbandoned,
  isLearnDraftGraded,
  mapLearnDraftRow,
  reclaimAbandonedLearnDrafts,
} from './learn-draft-store';

export async function getLearnModuleState(
  db: WriteBuddyD1Db,
  userId: string,
  now: Date,
): Promise<LearnModuleState> {
  const [lessons, answers, drafts, reminders] = await db.batch([
    db.select().from(learnLessons).where(eq(learnLessons.userId, userId)).orderBy(asc(learnLessons.completedAt)),
    db.select().from(learnAnswers).where(eq(learnAnswers.userId, userId)),
    db
      .select()
      .from(learnDrafts)
      .where(eq(learnDrafts.userId, userId))
      .orderBy(asc(learnDrafts.taskId), asc(learnDrafts.draftNo)),
    db
      .select({ remindAt: learnReminders.remindAt, requestedAt: learnReminders.requestedAt })
      .from(learnReminders)
      .where(and(eq(learnReminders.userId, userId), gt(learnReminders.remindAt, toUtcIso24(now)))),
  ]);

  if (drafts.some((row) => isLearnDraftAbandoned(row, now))) await reclaimAbandonedLearnDrafts(db, userId, now);
  const grading = drafts.find((row) => !isLearnDraftGraded(row) && !isLearnDraftAbandoned(row, now));

  // A reminder the learner has overtaken will not be sent, so the page must not promise it.
  const reminder = reminders.find(({ requestedAt }) =>
    !lessons.some(({ completedAt }) => completedAt > requestedAt) && !drafts.some(({ createdAt }) => createdAt > requestedAt));

  return learnModuleStateSchema.parse({
    lessons: lessons.map(({ lessonId, completedAt, sentence }) => ({ lessonId, completedAt, sentence })),
    answers: Object.fromEntries(answers.map((row) => [row.itemId, row.correct === 1])),
    drafts: drafts.filter(isLearnDraftGraded).map(mapLearnDraftRow),
    gradingDraft: grading ? { taskId: grading.taskId, draftNo: grading.draftNo } : null,
    reminderAt: reminder?.remindAt ?? null,
  });
}

/**
 * Saves a finished lesson. Repeating it is safe: the first completion date stays, and an answer
 * only ever changes from wrong to right. That holds for the review at the start of a later lesson
 * and for doing a lesson again, which is how a learner below 80% gets through the gate.
 */
export async function completeLearnLesson(
  db: WriteBuddyD1Db,
  userId: string,
  lessonId: LearnLessonId,
  data: CompleteLearnLessonRequest,
  now: Date,
): Promise<void> {
  const state = await getLearnModuleState(db, userId, now);
  if (!isLearnStepUnlocked(lessonId, state)) {
    throw new HTTPException(409, { message: 'An earlier step is not finished yet' });
  }
  for (const itemId of Object.keys(data.answers)) {
    const itemLesson = getLearnItemLesson(itemId);
    // Lessons open with questions missed in the ones before, so those may come along.
    if (!itemLesson || (itemLesson !== lessonId && !isLearnStepDone(itemLesson, state))) {
      throw new HTTPException(400, { message: 'Unknown question in answers' });
    }
  }

  const nowIso = toUtcIso24(now);
  const answersJson = JSON.stringify(
    Object.entries(data.answers).map(([itemId, correct]) => ({ itemId, correct: correct ? 1 : 0 })),
  );

  await db.batch([
    // One bound parameter for any number of answers, because D1 allows only 100.
    // `WHERE true` keeps SQLite from reading ON CONFLICT as a join condition.
    db
      .insert(learnAnswers)
      .select(
        sql`SELECT ${userId}, json_extract(value, '$.itemId'), json_extract(value, '$.correct'), ${nowIso}
            FROM json_each(${answersJson}) WHERE true`,
      )
      .onConflictDoUpdate({
        target: [learnAnswers.userId, learnAnswers.itemId],
        set: { correct: sql`excluded.correct`, answeredAt: sql`excluded.answered_at` },
        setWhere: sql`excluded.correct > ${learnAnswers.correct}`,
      }),
    db
      .insert(learnLessons)
      .values({ userId, lessonId, sentence: data.sentence ?? null, completedAt: nowIso })
      .onConflictDoUpdate({
        target: [learnLessons.userId, learnLessons.lessonId],
        set: { sentence: sql`COALESCE(excluded.sentence, ${learnLessons.sentence})` },
      }),
  ]);
}
