import { HTTPException } from 'hono/http-exception';
import { authUsers, createD1Client, type WriteBuddyD1Db } from '@writebuddy/db-d1';
import { desc, eq, sql, type SQL } from 'drizzle-orm';
import type { WorkerEnv } from '../env';

/** More matches than this would make the graded-users filter too large. */
export const USER_QUERY_ID_CAP = 500;

const authUserColumns = {
  id: authUsers.id,
  name: authUsers.name,
  email: authUsers.email,
  image: authUsers.image,
  createdAt: authUsers.createdAt,
};

export type AuthUserRecord = Pick<
  typeof authUsers.$inferSelect,
  'id' | 'name' | 'email' | 'image' | 'createdAt'
>;

/**
 * `instr` instead of `LIKE`: D1 caps LIKE patterns at 50 bytes, and `%` / `_`
 * must match literally. SQLite's `lower()` folds ASCII letters only.
 */
function matchesQuery(q: string | undefined): SQL | undefined {
  if (!q) return undefined;
  return sql`(instr(lower(${authUsers.email}), lower(${q})) > 0
    OR instr(lower(${authUsers.name}), lower(${q})) > 0)`;
}

export async function getAuthUser(
  db: WriteBuddyD1Db,
  userId: string,
): Promise<AuthUserRecord | null> {
  const rows = await db
    .select(authUserColumns)
    .from(authUsers)
    .where(eq(authUsers.id, userId))
    .limit(1);
  return rows[0] ?? null;
}

/** One bound parameter for any number of IDs, because D1 allows only 100. */
export async function getAuthUsersByIds(
  db: WriteBuddyD1Db,
  userIds: string[],
): Promise<Map<string, AuthUserRecord>> {
  if (userIds.length === 0) return new Map();
  const rows = await db
    .select(authUserColumns)
    .from(authUsers)
    .where(sql`${authUsers.id} IN (SELECT value FROM json_each(${JSON.stringify(userIds)}))`);
  return new Map(rows.map((row) => [row.id, row]));
}

/** Newest accounts first. */
export async function listAuthUsers(
  db: WriteBuddyD1Db,
  options: { q?: string; limit: number; offset: number },
): Promise<{ users: AuthUserRecord[]; total: number }> {
  const where = matchesQuery(options.q);
  const [users, counts] = await db.batch([
    db
      .select(authUserColumns)
      .from(authUsers)
      .where(where)
      .orderBy(desc(authUsers.createdAt), desc(authUsers.id))
      .limit(options.limit)
      .offset(options.offset),
    db.select({ total: sql<number>`COUNT(*)` }).from(authUsers).where(where),
  ]);
  return { users, total: Number(counts[0]?.total ?? 0) };
}

export async function findAuthUserIdsByQuery(db: WriteBuddyD1Db, q: string): Promise<string[]> {
  const rows = await db
    .select({ id: authUsers.id })
    .from(authUsers)
    .where(matchesQuery(q))
    .limit(USER_QUERY_ID_CAP + 1);
  if (rows.length > USER_QUERY_ID_CAP) {
    throw new HTTPException(400, { message: 'query too broad' });
  }
  return rows.map((row) => row.id);
}

/** Returns `null` only for an unknown user. D1 failures throw so the queue retries. */
export async function resolveUserEmail(userId: string, env: WorkerEnv): Promise<string | null> {
  const user = await getAuthUser(createD1Client(env.DB, 'first-primary'), userId);
  if (!user) console.warn(`[auth-user-directory] User not found (${userId})`);
  return user?.email ?? null;
}
