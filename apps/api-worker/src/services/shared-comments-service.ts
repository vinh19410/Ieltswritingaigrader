import { createClerkClient } from '@clerk/backend';
import { and, desc, eq, sql } from 'drizzle-orm';
import { HTTPException } from 'hono/http-exception';
import type {
  CreateShareComment,
  ShareComment,
  ShareCommentList,
  UpdateShareComment,
} from '@writebuddy/contracts';
import { shareComments, toUtcIso24, type WriteBuddyD1Db } from '@writebuddy/db-d1';
import type { WorkerEnv } from '../env';
import type { ClerkUserProfile, WorkerDeps } from '../types';
import { requireActiveShare } from './shared-submissions-service';

type ShareCommentRow = typeof shareComments.$inferSelect;

function toCommentDto(row: ShareCommentRow, viewerUserId: string): ShareComment {
  const base: ShareComment = {
    id: row.id,
    content: row.content,
    identityMode: row.identityMode as ShareComment['identityMode'],
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    isMine: row.commenterUserId === viewerUserId,
  };
  if (row.identityMode !== 'public') return base;
  return { ...base, displayName: row.displayName ?? 'Learner', avatarUrl: row.avatarUrl ?? null };
}

async function resolvePublicIdentity(
  userId: string,
  env: WorkerEnv,
  deps?: WorkerDeps,
): Promise<ClerkUserProfile> {
  try {
    if (deps?.getClerkUserProfile) {
      return await deps.getClerkUserProfile(userId, env);
    }
    const secretKey = env.CLERK_SECRET_KEY?.trim();
    if (!secretKey) throw new Error('CLERK_SECRET_KEY is not configured');

    const user = await createClerkClient({ secretKey }).users.getUser(userId);
    const displayName =
      [user.firstName, user.lastName].filter(Boolean).join(' ').trim() ||
      user.username ||
      'Learner';
    const avatarUrl =
      typeof user.imageUrl === 'string' && user.imageUrl.startsWith('https://')
        ? user.imageUrl
        : null;
    return { displayName, avatarUrl };
  } catch (err) {
    console.warn(`[shared-comments] Identity lookup failed for ${userId}:`, err instanceof Error ? err.message : String(err));
    throw new HTTPException(502, { message: 'Unable to resolve public identity. Please try again.' });
  }
}

async function requireComment(
  db: WriteBuddyD1Db,
  shareId: string,
  commentId: string,
): Promise<ShareCommentRow> {
  const rows = await db
    .select()
    .from(shareComments)
    .where(and(eq(shareComments.id, commentId), eq(shareComments.shareId, shareId)))
    .limit(1);
  if (!rows[0]) throw new HTTPException(404, { message: 'Comment not found' });
  return rows[0];
}

export async function listShareComments(
  db: WriteBuddyD1Db,
  shareToken: string,
  viewerUserId: string,
  page: number,
  limit: number,
): Promise<ShareCommentList> {
  const share = await requireActiveShare(db, shareToken);
  const safePage = Math.max(Math.trunc(Number.isFinite(page) ? page : 1), 1);
  const safeLimit = Math.min(Math.max(Math.trunc(Number.isFinite(limit) ? limit : 20), 1), 20);
  const offset = (safePage - 1) * safeLimit;

  const [rows, countRows] = await db.batch([
    db
      .select()
      .from(shareComments)
      .where(eq(shareComments.shareId, share.id))
      .orderBy(desc(shareComments.createdAt), desc(shareComments.id))
      .limit(safeLimit)
      .offset(offset),
    db
      .select({ total: sql<number>`COUNT(*)` })
      .from(shareComments)
      .where(eq(shareComments.shareId, share.id)),
  ]);

  const total = Number(countRows[0]?.total ?? 0);
  return {
    items: rows.map((row) => toCommentDto(row, viewerUserId)),
    total,
    page: safePage,
    limit: safeLimit,
    totalPages: Math.ceil(total / safeLimit) || 0,
  };
}

export async function createShareComment(
  db: WriteBuddyD1Db,
  env: WorkerEnv,
  deps: WorkerDeps | undefined,
  shareToken: string,
  userId: string,
  input: CreateShareComment,
): Promise<ShareComment> {
  const share = await requireActiveShare(db, shareToken);
  if (share.userId === userId) {
    throw new HTTPException(403, {
      message: 'Submission owners cannot comment on their own shared submission',
    });
  }

  const nowIso = toUtcIso24(deps?.now ? deps.now() : new Date());
  const identity =
    input.identityMode === 'public' ? await resolvePublicIdentity(userId, env, deps) : null;

  const row: ShareCommentRow = {
    id: crypto.randomUUID(),
    shareId: share.id,
    commenterUserId: userId,
    identityMode: input.identityMode,
    displayName: identity?.displayName ?? null,
    avatarUrl: identity?.avatarUrl ?? null,
    content: input.content.trim(),
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  await db.insert(shareComments).values(row);
  return toCommentDto(row, userId);
}

export async function updateShareComment(
  db: WriteBuddyD1Db,
  shareToken: string,
  userId: string,
  commentId: string,
  input: UpdateShareComment,
  now: Date = new Date(),
): Promise<ShareComment> {
  const share = await requireActiveShare(db, shareToken);
  const comment = await requireComment(db, share.id, commentId);
  if (comment.commenterUserId !== userId) {
    throw new HTTPException(403, { message: 'You can only edit your own comments' });
  }

  const updated = await db
    .update(shareComments)
    .set({ content: input.content.trim(), updatedAt: toUtcIso24(now) })
    .where(and(eq(shareComments.id, comment.id), eq(shareComments.commenterUserId, userId)))
    .returning();

  if (!updated[0]) throw new HTTPException(403, { message: 'You can only edit your own comments' });
  return toCommentDto(updated[0], userId);
}

export async function deleteShareComment(
  db: WriteBuddyD1Db,
  shareToken: string,
  userId: string,
  commentId: string,
): Promise<void> {
  const share = await requireActiveShare(db, shareToken);
  const comment = await requireComment(db, share.id, commentId);
  if (comment.commenterUserId !== userId) {
    throw new HTTPException(403, { message: 'You can only delete your own comments' });
  }

  const deleted = await db
    .delete(shareComments)
    .where(and(eq(shareComments.id, comment.id), eq(shareComments.commenterUserId, userId)))
    .returning({ id: shareComments.id });

  if (deleted.length === 0) {
    throw new HTTPException(403, { message: 'You can only delete your own comments' });
  }
}
