import { HTTPException } from 'hono/http-exception';
import type {
  AdminUserDetail,
  AdminUserListItem,
  AdminUserPlan,
  AdminUsersListQuery,
  AdminUsersListResponse,
  PaginatedResponse,
  SubmissionDetail,
  SubmissionListItem,
} from '@writebuddy/contracts';
import type { WriteBuddyD1Db } from '@writebuddy/db-d1';
import {
  findQuestionImageUrl,
  hasEssaysForUser,
  loadEffectivePlansByUserIds,
} from './admin-users-plans-sql';
import {
  loadLatestGradesByUserIds,
  queryGradedUsersPage,
  type LatestGradeRow,
} from './admin-users-sql';
import {
  findAuthUserIdsByQuery,
  getAuthUser,
  getAuthUsersByIds,
  listAuthUsers,
  type AuthUserRecord,
} from './auth-user-directory';
import { resolveEffectiveSubscription } from './lazy-subscription';
import { getSubmissionForUser, listSubmissionsForUser } from './submission-queries';

const FREE_PLAN: AdminUserPlan = { tier: 'free', status: null, endDate: null };

function toAdminUserItem(
  user: AuthUserRecord,
  plan: AdminUserPlan | undefined,
  grade: LatestGradeRow | undefined,
): AdminUserListItem {
  return {
    userId: user.id,
    displayName: user.name.trim() || user.email.split('@')[0] || 'Anonymous',
    email: user.email,
    imageUrl: user.image,
    plan: plan ?? { ...FREE_PLAN },
    overallBand: grade?.overallBand ?? null,
    lastGradedAt: grade?.lastGradedAt ?? null,
    createdAt: user.createdAt,
  };
}

/** For user IDs that still own essays or grades but have no account row. */
function buildAnonymousUserItem(
  userId: string,
  plan: AdminUserPlan | undefined,
  grade: LatestGradeRow | undefined,
): AdminUserDetail {
  const lastGradedAt = grade?.lastGradedAt ?? null;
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

export async function listAdminUsers(
  db: WriteBuddyD1Db,
  query: AdminUsersListQuery,
  now: Date = new Date(),
): Promise<AdminUsersListResponse> {
  const safePage = Math.max(query.page, 1);
  const safeLimit = Math.min(Math.max(query.limit, 1), 50);
  const offset = (safePage - 1) * safeLimit;
  const sort = query.sort ?? 'createdAt';
  const q = query.q?.trim() || undefined;

  if (sort === 'createdAt') {
    const { users, total } = await listAuthUsers(db, { q, limit: safeLimit, offset });
    const ids = users.map((user) => user.id);
    const [plans, grades] = await Promise.all([
      loadEffectivePlansByUserIds(db, ids, now),
      loadLatestGradesByUserIds(db, ids),
    ]);
    return {
      items: users.map((user) => toAdminUserItem(user, plans.get(user.id), grades.get(user.id))),
      total,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.ceil(total / safeLimit),
      universe: 'registered',
    };
  }

  const filterIds = q ? await findAuthUserIdsByQuery(db, q) : undefined;
  const { rows, total } = await queryGradedUsersPage(db, { filterIds, sort, limit: safeLimit, offset });
  const ids = rows.map((row) => row.userId);
  const [users, plans] = await Promise.all([
    getAuthUsersByIds(db, ids),
    loadEffectivePlansByUserIds(db, ids, now),
  ]);

  return {
    items: rows.map((row) => {
      const user = users.get(row.userId);
      return user
        ? toAdminUserItem(user, plans.get(row.userId), row)
        : buildAnonymousUserItem(row.userId, plans.get(row.userId), row);
    }),
    total,
    page: safePage,
    limit: safeLimit,
    totalPages: Math.ceil(total / safeLimit),
    universe: 'graded',
  };
}

export async function getAdminUser(
  db: WriteBuddyD1Db,
  userId: string,
  now: Date = new Date(),
): Promise<AdminUserDetail> {
  const [user, effectivePlan, grades] = await Promise.all([
    getAuthUser(db, userId),
    resolveEffectiveSubscription(db, userId, now),
    loadLatestGradesByUserIds(db, [userId]),
  ]);
  const plan: AdminUserPlan = {
    tier: effectivePlan.tier,
    status: effectivePlan.status,
    endDate: effectivePlan.endDate,
  };
  const grade = grades.get(userId);

  if (user) return toAdminUserItem(user, plan, grade);
  if (!grade && !(await hasEssaysForUser(db, userId))) {
    throw new HTTPException(404, { message: 'User not found' });
  }
  return buildAnonymousUserItem(userId, plan, grade);
}

export async function listAdminUserSubmissions(
  db: WriteBuddyD1Db,
  userId: string,
  page: number,
  limit: number,
): Promise<PaginatedResponse<SubmissionListItem>> {
  return listSubmissionsForUser(db, userId, page, limit);
}

export async function getAdminUserSubmission(
  db: WriteBuddyD1Db,
  userId: string,
  submissionId: string,
): Promise<SubmissionDetail> {
  const detail = await getSubmissionForUser(db, userId, submissionId);
  const questionId = detail.essay.questionId;
  const questionImageUrl = questionId ? await findQuestionImageUrl(db, questionId) : null;
  return { ...detail, questionImageUrl };
}
