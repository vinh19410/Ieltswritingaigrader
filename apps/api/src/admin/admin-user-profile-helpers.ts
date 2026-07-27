import type { Db } from 'mongodb';
import type { AdminUserDetail, AdminUserPlan } from '@writebuddy/contracts';

const FREE_PLAN: AdminUserPlan = { tier: 'free', status: null, endDate: null };

/** Clerk API errors expose `status` directly per ClerkAPIResponseError. */
export function isClerkNotFoundError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const status = (err as { status?: unknown }).status;
  if (status === 404) return true;
  const nestedStatus = (err as { response?: { status?: unknown } }).response
    ?.status;
  return nestedStatus === 404;
}

export async function hasEssaysForUser(db: Db, userId: string): Promise<boolean> {
  const count = await db
    .collection('essays')
    .countDocuments({ userId }, { limit: 1 });
  return count > 0;
}

/**
 * Builds the Mongo-only "Anonymous" profile used when Clerk 404s but the
 * user still has essays or grading results (same shape as the graded-list
 * universe row).
 */
export function buildAnonymousUserProfile(
  userId: string,
  plan: AdminUserPlan | undefined,
  grade: { overallBand: number | null; lastGradedAt: Date | null } | undefined,
): AdminUserDetail {
  const lastGradedAt = grade?.lastGradedAt ? grade.lastGradedAt.toISOString() : null;

  return {
    userId,
    displayName: 'Anonymous',
    email: null,
    imageUrl: null,
    plan: plan ?? { ...FREE_PLAN },
    overallBand: grade?.overallBand ?? null,
    lastGradedAt,
    createdAt: lastGradedAt ?? '1970-01-01T00:00:00.000Z',
  };
}
