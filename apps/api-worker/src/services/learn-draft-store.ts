import { and, eq, isNull, lt } from 'drizzle-orm';
import { learnDraftSchema, type GeneratedLearnDraftFeedback, type LearnDraft } from '@writebuddy/contracts';
import { learnDrafts, toUtcIso24, type WriteBuddyD1Db } from '@writebuddy/db-d1';
import { calculateOverallBand } from '@writebuddy/domain/grading';
import { releaseSlots } from './quota-atomic';

export type LearnDraftRow = typeof learnDrafts.$inferSelect;

/** A grading is cut off after 28 seconds, so a claim this old has lost its Worker. */
const ABANDONED_AFTER_MS = 90_000;

export function isLearnDraftGraded(row: LearnDraftRow): boolean {
  return row.feedbackJson !== null;
}

export function isLearnDraftAbandoned(row: LearnDraftRow, now: Date): boolean {
  return !isLearnDraftGraded(row) && now.getTime() - Date.parse(row.createdAt) > ABANDONED_AFTER_MS;
}

export function mapLearnDraftRow(row: LearnDraftRow): LearnDraft {
  return learnDraftSchema.parse({
    ...(JSON.parse(row.feedbackJson ?? 'null') as object),
    taskId: row.taskId,
    draftNo: row.draftNo,
    content: row.content,
    paraphrases: JSON.parse(row.paraphrasesJson),
    wordCount: row.wordCount,
    overallBand: row.overallBand,
    createdAt: row.createdAt,
  });
}

/** Takes the draft number for this request. False when another request already holds it. */
export async function claimLearnDraft(db: WriteBuddyD1Db, row: typeof learnDrafts.$inferInsert): Promise<boolean> {
  const inserted = await db
    .insert(learnDrafts)
    .values(row)
    .onConflictDoNothing({ target: [learnDrafts.userId, learnDrafts.taskId, learnDrafts.draftNo] })
    .returning({ id: learnDrafts.id });
  return inserted.length > 0;
}

export async function finishLearnDraft(
  db: WriteBuddyD1Db,
  draftId: string,
  feedback: GeneratedLearnDraftFeedback,
): Promise<LearnDraft | null> {
  const rows = await db
    .update(learnDrafts)
    .set({ overallBand: calculateOverallBand(feedback.bands), feedbackJson: JSON.stringify(feedback) })
    .where(and(eq(learnDrafts.id, draftId), isNull(learnDrafts.feedbackJson)))
    .returning();
  return rows[0] ? mapLearnDraftRow(rows[0]) : null;
}

/** Frees the draft number. Only the caller whose DELETE hit the row may give the grading back. */
export async function dropLearnDraftClaim(
  db: WriteBuddyD1Db,
  draftId: string,
  { hasReservedSlot }: { hasReservedSlot: boolean },
): Promise<void> {
  const dropped = await db
    .delete(learnDrafts)
    .where(and(eq(learnDrafts.id, draftId), isNull(learnDrafts.feedbackJson)))
    .returning({ userId: learnDrafts.userId, quotaDateKey: learnDrafts.quotaDateKey });
  if (dropped[0] && hasReservedSlot) await releaseSlots(db, dropped[0].userId, dropped[0].quotaDateKey, 1);
}

/** Cleans up after gradings that died with their Worker, and gives back what they cost. */
export async function reclaimAbandonedLearnDrafts(db: WriteBuddyD1Db, userId: string, now: Date): Promise<void> {
  const cutoff = toUtcIso24(new Date(now.getTime() - ABANDONED_AFTER_MS));
  const dropped = await db
    .delete(learnDrafts)
    .where(and(eq(learnDrafts.userId, userId), isNull(learnDrafts.feedbackJson), lt(learnDrafts.createdAt, cutoff)))
    .returning({ quotaDateKey: learnDrafts.quotaDateKey });
  for (const { quotaDateKey } of dropped) await releaseSlots(db, userId, quotaDateKey, 1);
}
