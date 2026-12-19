import { drizzle, type DrizzleD1Database } from 'drizzle-orm/d1';
import * as schema from './schema/index.js';

export type D1ReadMode = 'first-primary' | 'first-unconstrained';
export type WriteBuddyD1Db = DrizzleD1Database<typeof schema>;

type SessionCapableD1 = D1Database & {
  withSession?: (constraintOrBookmark?: string) => D1DatabaseSession;
};

/**
 * Creates a Drizzle ORM client scoped to a D1 Read Replication session.
 * - `'first-primary'`: default for all authenticated, mutating, webhook, and `/internal/*` routes.
 * - `'first-unconstrained'`: ONLY for the 3 public read routes (`/writing-questions*`, `/leaderboard`, `/vocabulary/lookup`).
 */
export function createD1Client(
  db: D1Database,
  mode: D1ReadMode = 'first-primary',
): WriteBuddyD1Db {
  const candidate = db as SessionCapableD1;
  const target =
    typeof candidate.withSession === 'function'
      ? (candidate.withSession(mode) as unknown as D1Database)
      : db;
  return drizzle(target, { schema });
}
