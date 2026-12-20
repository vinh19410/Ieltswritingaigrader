import { and, eq } from 'drizzle-orm';
import { HTTPException } from 'hono/http-exception';
import {
  buildShareUrlPath,
  createShareToken,
  sharedSubmissionSchema,
  type SharedSubmission,
  type SubmissionShareState,
} from '@writebuddy/contracts';
import {
  essays,
  gradingResults,
  gradingRewrites,
  submissionShares,
  toUtcIso24,
  type WriteBuddyD1Db,
} from '@writebuddy/db-d1';
import { mapGradingPayload } from './grading-payload-mapper';

export type SubmissionShareRow = typeof submissionShares.$inferSelect;

async function requireOwnedEssay(
  db: WriteBuddyD1Db,
  userId: string,
  submissionId: string,
): Promise<void> {
  const rows = await db
    .select({ id: essays.id })
    .from(essays)
    .where(and(eq(essays.id, submissionId), eq(essays.userId, userId)))
    .limit(1);

  if (!rows[0]) {
    throw new HTTPException(404, { message: 'Submission not found' });
  }
}

async function findShareBySubmission(
  db: WriteBuddyD1Db,
  submissionId: string,
): Promise<SubmissionShareRow | null> {
  const rows = await db
    .select()
    .from(submissionShares)
    .where(eq(submissionShares.submissionId, submissionId))
    .limit(1);
  return rows[0] ?? null;
}

export async function requireActiveShare(
  db: WriteBuddyD1Db,
  shareToken: string,
): Promise<SubmissionShareRow> {
  const rows = await db
    .select()
    .from(submissionShares)
    .where(and(eq(submissionShares.shareToken, shareToken), eq(submissionShares.status, 'active')))
    .limit(1);

  if (!rows[0]) {
    throw new HTTPException(404, { message: 'Shared submission not found' });
  }
  return rows[0];
}

function toOwnerState(share: SubmissionShareRow | null): SubmissionShareState {
  if (!share || share.status !== 'active') {
    return {
      enabled: false,
      ...(share?.updatedAt ? { updatedAt: share.updatedAt } : {}),
    };
  }
  return {
    enabled: true,
    shareToken: share.shareToken,
    shareUrlPath: buildShareUrlPath(share.shareToken),
    updatedAt: share.updatedAt,
  };
}

export async function getOwnerShareState(
  db: WriteBuddyD1Db,
  userId: string,
  submissionId: string,
): Promise<SubmissionShareState> {
  await requireOwnedEssay(db, userId, submissionId);
  const share = await findShareBySubmission(db, submissionId);
  return toOwnerState(share);
}

export async function setOwnerShareEnabled(
  db: WriteBuddyD1Db,
  userId: string,
  submissionId: string,
  enabled: boolean,
  now: Date = new Date(),
): Promise<SubmissionShareState> {
  await requireOwnedEssay(db, userId, submissionId);
  const nowIso = toUtcIso24(now);
  const existing = await findShareBySubmission(db, submissionId);

  if (!enabled) {
    if (!existing) return { enabled: false };
    if (existing.status === 'disabled') return toOwnerState(existing);

    const updated = await db
      .update(submissionShares)
      .set({ status: 'disabled', updatedAt: nowIso })
      .where(and(eq(submissionShares.id, existing.id), eq(submissionShares.status, 'active')))
      .returning();

    return toOwnerState(updated[0] ?? { ...existing, status: 'disabled', updatedAt: nowIso });
  }

  if (!existing) {
    const newRow: SubmissionShareRow = {
      id: crypto.randomUUID(),
      shareToken: createShareToken(),
      submissionId,
      userId,
      status: 'active',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const inserted = await db
      .insert(submissionShares)
      .values(newRow)
      .onConflictDoNothing({ target: submissionShares.submissionId })
      .returning();

    if (inserted[0]) return toOwnerState(inserted[0]);
    const raced = await findShareBySubmission(db, submissionId);
    return toOwnerState(raced);
  }

  if (existing.status === 'active') {
    return toOwnerState(existing);
  }

  const rotatedToken = createShareToken();
  const updated = await db
    .update(submissionShares)
    .set({ status: 'active', shareToken: rotatedToken, updatedAt: nowIso })
    .where(and(eq(submissionShares.id, existing.id), eq(submissionShares.status, 'disabled')))
    .returning();

  if (updated[0]) return toOwnerState(updated[0]);
  const current = await findShareBySubmission(db, submissionId);
  return toOwnerState(current);
}

export async function getSharedSubmission(
  db: WriteBuddyD1Db,
  shareToken: string,
  viewerUserId: string,
): Promise<SharedSubmission> {
  const share = await requireActiveShare(db, shareToken);

  const [essayRows, gradingRows, rewriteRows] = await db.batch([
    db.select().from(essays).where(eq(essays.id, share.submissionId)).limit(1),
    db.select().from(gradingResults).where(eq(gradingResults.essayId, share.submissionId)).limit(1),
    db.select().from(gradingRewrites).where(eq(gradingRewrites.essayId, share.submissionId)).limit(1),
  ]);

  const essay = essayRows[0];
  if (!essay) {
    throw new HTTPException(404, { message: 'Shared submission not found' });
  }

  const payload = {
    shareToken: share.shareToken,
    canComment: share.userId !== viewerUserId,
    essay: {
      content: essay.content,
      question: essay.question,
      task: essay.task,
      type: essay.type,
      ...(essay.questionId ? { questionId: essay.questionId } : {}),
    },
    wordCount: essay.wordCount,
    submittedAt: essay.submittedAt,
    gradingResult: mapGradingPayload(gradingRows[0], rewriteRows[0]),
  };

  const parsed = sharedSubmissionSchema.safeParse(payload);
  if (!parsed.success) {
    console.error(
      '[shared-submissions] Stored payload failed schema validation:',
      parsed.error.issues[0]?.message ?? 'unknown',
    );
    throw new HTTPException(500, { message: 'Stored shared submission is invalid' });
  }
  return parsed.data;
}
