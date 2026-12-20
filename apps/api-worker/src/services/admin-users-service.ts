import { HTTPException } from 'hono/http-exception';
import type {
  AdminUserDetail,
  AdminUserPlan,
  AdminUsersListQuery,
  AdminUsersListResponse,
  PaginatedResponse,
  SubmissionDetail,
  SubmissionListItem,
} from '@writebuddy/contracts';
import type { WriteBuddyD1Db } from '@writebuddy/db-d1';
import type { WorkerEnv } from '../env';
import type { AdminClerkUserLike, WorkerDeps } from '../types';
import {
  buildAnonymousUserItem,
  getClerkAdminClient,
  hydrateClerkUsers,
  isClerkNotFoundError,
  resolveClerkQueryIds,
  toAdminUserItem,
} from './admin-users-clerk';
import {
  findQuestionImageUrl,
  hasEssaysForUser,
  loadEffectivePlansByUserIds,
} from './admin-users-plans-sql';
import { loadLatestGradesByUserIds, queryGradedUsersPage } from './admin-users-sql';
import { resolveEffectiveSubscription } from './lazy-subscription';
import { getSubmissionForUser, listSubmissionsForUser } from './submission-queries';

export async function listAdminUsers(
  db: WriteBuddyD1Db,
  env: WorkerEnv,
  query: AdminUsersListQuery,
  deps?: WorkerDeps,
): Promise<AdminUsersListResponse> {
  const safePage = Math.max(query.page, 1);
  const safeLimit = Math.min(Math.max(query.limit, 1), 50);
  const sort = query.sort ?? 'createdAt';
  const q = query.q?.trim() || undefined;
  const now = deps?.now ? deps.now() : new Date();
  const clerk = getClerkAdminClient(env, deps);

  if (sort === 'createdAt') {
    const offset = (safePage - 1) * safeLimit;
    const response = await clerk.getUserList({
      limit: safeLimit,
      offset,
      orderBy: '-created_at',
      ...(q ? { query: q } : {}),
    });
    const ids = response.data.map((u) => u.id);
    const [plans, grades] = await Promise.all([
      loadEffectivePlansByUserIds(db, ids, now),
      loadLatestGradesByUserIds(db, ids),
    ]);
    const total = response.totalCount;
    return {
      items: response.data.map((u) => toAdminUserItem(u, plans.get(u.id), grades.get(u.id))),
      total,
      page: safePage,
      limit: safeLimit,
      totalPages: total === 0 ? 0 : Math.ceil(total / safeLimit),
      universe: 'clerk',
    };
  }

  let filterIds: string[] | undefined;
  if (q) {
    filterIds = await resolveClerkQueryIds(clerk, q);
    if (filterIds.length === 0) {
      return { items: [], total: 0, page: safePage, limit: safeLimit, totalPages: 0, universe: 'graded' };
    }
  }

  const offset = (safePage - 1) * safeLimit;
  const { rows, total } = await queryGradedUsersPage(db, { filterIds, sort, limit: safeLimit, offset });
  const ids = rows.map((row) => row.userId);
  const [clerkMap, plans] = await Promise.all([
    hydrateClerkUsers(clerk, ids),
    loadEffectivePlansByUserIds(db, ids, now),
  ]);

  const items = rows.map((row) => {
    const clerkUser = clerkMap.get(row.userId);
    return clerkUser
      ? toAdminUserItem(clerkUser, plans.get(row.userId), row)
      : buildAnonymousUserItem(row.userId, plans.get(row.userId), row);
  });

  return {
    items,
    total,
    page: safePage,
    limit: safeLimit,
    totalPages: total === 0 ? 0 : Math.ceil(total / safeLimit),
    universe: 'graded',
  };
}

export async function getAdminUser(
  db: WriteBuddyD1Db,
  env: WorkerEnv,
  userId: string,
  deps?: WorkerDeps,
): Promise<AdminUserDetail> {
  const clerk = getClerkAdminClient(env, deps);
  let clerkUser: AdminClerkUserLike | undefined;
  try {
    clerkUser = await clerk.getUser(userId);
  } catch (err) {
    if (!isClerkNotFoundError(err)) {
      throw new HTTPException(502, {
        message: 'Unable to resolve user from Clerk. Please try again.',
      });
    }
  }

  const now = deps?.now ? deps.now() : new Date();
  const [effectivePlan, grades] = await Promise.all([
    resolveEffectiveSubscription(db, userId, now),
    loadLatestGradesByUserIds(db, [userId]),
  ]);
  const plan: AdminUserPlan = {
    tier: effectivePlan.tier,
    status: effectivePlan.status,
    endDate: effectivePlan.endDate,
  };
  const grade = grades.get(userId);

  if (clerkUser) {
    return toAdminUserItem(clerkUser, plan, grade);
  }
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
