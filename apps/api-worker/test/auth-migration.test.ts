import { applyD1Migrations, env } from 'cloudflare:test';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { authAccounts, authUsers, createD1Client, users } from '@writebuddy/db-d1';

const NOW = '2026-12-24T05:00:00.000Z';
// The previous column name comes from the migration itself.
const OLD_COLUMN = /RENAME COLUMN [`"]?(\w+)[`"]? TO/i.exec(
  env.TEST_MIGRATIONS.flatMap((migration) => migration.queries).join('\n'),
)?.[1];
const OLD_IDENTITY_TABLE = ['leaderboard', 'user', 'identities'].join('_');

/** The manual rollback documented in phase 01 of the Better Auth plan. */
const ROLLBACK_SQL = [
  'DROP TABLE auth_sessions',
  'DROP TABLE auth_accounts',
  'DROP TABLE auth_verifications',
  'DROP TABLE auth_rate_limits',
  'DROP TABLE auth_users',
  'DROP INDEX idx_share_comments_commenter_user_id',
  'DROP INDEX users_auth_user_id_unique',
  `ALTER TABLE users RENAME COLUMN auth_user_id TO ${OLD_COLUMN}`,
  `CREATE UNIQUE INDEX users_${OLD_COLUMN}_unique ON users (${OLD_COLUMN})`,
  `CREATE TABLE ${OLD_IDENTITY_TABLE} (
    user_id text PRIMARY KEY NOT NULL, display_name text, avatar_url text, updated_at text NOT NULL,
    CONSTRAINT chk_leaderboard_identities_updated_at_utc24 CHECK(length(updated_at) = 24 AND updated_at LIKE '%Z')
  ) STRICT`,
  `DELETE FROM d1_migrations WHERE name = '0001_better_auth.sql'`,
];

describe('0001_better_auth.sql', () => {
  it('keeps existing user rows through rollback and re-apply', async () => {
    await env.DB.batch(ROLLBACK_SQL.map((statement) => env.DB.prepare(statement)));
    await env.DB.prepare(
      `INSERT INTO users (id, ${OLD_COLUMN}, tier, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?4)`,
    )
      .bind('row_1', 'user_legacy_1', 'premium', NOW)
      .run();

    await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);

    const db = createD1Client(env.DB, 'first-primary');
    const rows = await db.select().from(users).where(eq(users.authUserId, 'user_legacy_1'));
    expect(rows).toEqual([
      {
        id: 'row_1',
        authUserId: 'user_legacy_1',
        tier: 'premium',
        renewalReminderAt: null,
        createdAt: NOW,
        updatedAt: NOW,
      },
    ]);

    // The unique index must follow the renamed column, or payment upserts would fail.
    await env.DB.prepare(
      `INSERT INTO users (id, auth_user_id, tier, created_at, updated_at) VALUES ('row_2', 'user_legacy_1', 'free', ?1, ?1)
       ON CONFLICT(auth_user_id) DO UPDATE SET tier = excluded.tier`,
    )
      .bind(NOW)
      .run();
    expect(await db.select({ id: users.id, tier: users.tier }).from(users)).toEqual([
      { id: 'row_1', tier: 'free' },
    ]);
  });

  it('never stores the same Google account twice', async () => {
    const db = createD1Client(env.DB, 'first-primary');
    const times = { createdAt: NOW, updatedAt: NOW };
    await db.insert(authUsers).values([
      { id: 'au_10', name: 'A', email: 'g1@example.com', ...times },
      { id: 'au_11', name: 'B', email: 'g2@example.com', ...times },
    ]);
    const google = { providerId: 'google', accountId: 'g-1', ...times };
    await db.insert(authAccounts).values({ id: 'ac_1', userId: 'au_10', ...google });

    await expect(
      db.insert(authAccounts).values({ id: 'ac_2', userId: 'au_11', ...google }),
    ).rejects.toThrow();
    await db
      .insert(authAccounts)
      .values({ id: 'ac_3', userId: 'au_11', ...google, providerId: 'credential' });
  });

  it('rejects duplicate emails and timestamps that are not 24-char UTC', async () => {
    const db = createD1Client(env.DB, 'first-primary');
    const base = { name: 'A', email: 'a@example.com', createdAt: NOW, updatedAt: NOW };
    await db.insert(authUsers).values({ id: 'au_1', ...base });

    await expect(db.insert(authUsers).values({ id: 'au_2', ...base })).rejects.toThrow();
    await expect(
      db.insert(authUsers).values({ id: 'au_3', ...base, email: 'c@example.com', createdAt: '2026-12-24' }),
    ).rejects.toThrow();
  });
});
