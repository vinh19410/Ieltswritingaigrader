import { createClerkClient } from '@clerk/backend';
import { HTTPException } from 'hono/http-exception';
import type { AdminUserDetail, AdminUserListItem, AdminUserPlan } from '@writebuddy/contracts';
import type { WorkerEnv } from '../env';
import type { AdminClerkClient, AdminClerkUserLike, WorkerDeps } from '../types';
import type { LatestGradeRow } from './admin-users-sql';

const FREE_PLAN: AdminUserPlan = { tier: 'free', status: null, endDate: null };
export const CLERK_QUERY_ID_CAP = 500;
const CLERK_BATCH = 100;

export function getClerkAdminClient(env: WorkerEnv, deps?: WorkerDeps): AdminClerkClient {
  if (deps?.clerkAdminClient) return deps.clerkAdminClient;
  const secretKey = env.CLERK_SECRET_KEY?.trim();
  if (!secretKey) {
    throw new HTTPException(503, { message: 'CLERK_SECRET_KEY is not configured' });
  }
  const client = createClerkClient({ secretKey });
  return {
    getUser: (userId) => client.users.getUser(userId) as unknown as Promise<AdminClerkUserLike>,
    getUserList: (params) =>
      client.users.getUserList(params) as unknown as Promise<{
        data: AdminClerkUserLike[];
        totalCount: number;
      }>,
  };
}

export function isClerkNotFoundError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const status = (err as { status?: unknown }).status;
  if (status === 404) return true;
  return (err as { response?: { status?: unknown } }).response?.status === 404;
}

export function toAdminUserItem(
  user: AdminClerkUserLike,
  plan: AdminUserPlan | undefined,
  grade: LatestGradeRow | undefined,
): AdminUserListItem {
  const email =
    user.primaryEmailAddress?.emailAddress ??
    user.emailAddresses?.[0]?.emailAddress ??
    null;
  const displayName =
    [user.firstName, user.lastName].filter(Boolean).join(' ') ||
    user.username ||
    email?.split('@')[0] ||
    'Anonymous';

  return {
    userId: user.id,
    displayName,
    email,
    imageUrl: user.imageUrl ?? null,
    plan: plan ?? { ...FREE_PLAN },
    overallBand: grade?.overallBand ?? null,
    lastGradedAt: grade?.lastGradedAt ?? null,
    createdAt: new Date(user.createdAt).toISOString(),
  };
}

export function buildAnonymousUserItem(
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

export async function resolveClerkQueryIds(
  clerk: AdminClerkClient,
  q: string,
): Promise<string[]> {
  const ids: string[] = [];
  let offset = 0;

  for (;;) {
    const response = await clerk.getUserList({
      query: q,
      limit: CLERK_BATCH,
      offset,
      orderBy: '-created_at',
    });
    for (const user of response.data) {
      ids.push(user.id);
    }
    if (ids.length > CLERK_QUERY_ID_CAP) {
      throw new HTTPException(400, { message: 'query too broad' });
    }
    if (response.data.length < CLERK_BATCH) break;
    offset += CLERK_BATCH;
  }
  return ids;
}

export async function hydrateClerkUsers(
  clerk: AdminClerkClient,
  userIds: string[],
): Promise<Map<string, AdminClerkUserLike>> {
  const map = new Map<string, AdminClerkUserLike>();
  for (let i = 0; i < userIds.length; i += CLERK_BATCH) {
    const batch = userIds.slice(i, i + CLERK_BATCH);
    try {
      const response = await clerk.getUserList({ userId: batch, limit: batch.length });
      for (const user of response.data) {
        map.set(user.id, user);
      }
    } catch {
      // Partial Clerk hydration failure falls back to Anonymous row.
    }
  }
  return map;
}
