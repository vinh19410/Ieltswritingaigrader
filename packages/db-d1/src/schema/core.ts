import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
} from 'drizzle-orm/sqlite-core';

const utc24 = (col: string) => sql.raw(`length(${col}) = 24 AND ${col} LIKE '%Z'`);
const nullableUtc24 = (col: string) =>
  sql.raw(`${col} IS NULL OR (length(${col}) = 24 AND ${col} LIKE '%Z')`);

export const users = sqliteTable(
  'users',
  {
    id: text('id').primaryKey(),
    clerkId: text('clerk_id').notNull().unique(),
    tier: text('tier').notNull().default('free'),
    renewalReminderAt: text('renewal_reminder_at'),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  () => [
    check('chk_users_created_at_utc24', utc24('created_at')),
    check('chk_users_updated_at_utc24', utc24('updated_at')),
    check('chk_users_renewal_reminder_utc24', nullableUtc24('renewal_reminder_at')),
  ],
);

export const userSettings = sqliteTable(
  'user_settings',
  {
    userId: text('user_id').primaryKey(),
    targetBand: real('target_band'),
    currentBand: real('current_band'),
    emailGradingPdf: integer('email_grading_pdf').notNull().default(1),
    onboardingCompleted: integer('onboarding_completed').notNull().default(0),
    onboardingJson: text('onboarding_json'),
    updatedAt: text('updated_at').notNull(),
  },
  () => [
    check('chk_user_settings_email_pdf_bool', sql.raw('email_grading_pdf IN (0, 1)')),
    check('chk_user_settings_onboarding_completed_bool', sql.raw('onboarding_completed IN (0, 1)')),
    check('chk_user_settings_updated_at_utc24', utc24('updated_at')),
  ],
);

export const userDailyQuotas = sqliteTable(
  'user_daily_quotas',
  {
    userId: text('user_id').notNull(),
    date: text('date').notNull(),
    count: integer('count').notNull().default(0),
    createdAt: text('created_at').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.date] }),
    index('idx_user_daily_quotas_created_at').on(t.createdAt),
    check('chk_user_daily_quotas_created_at_utc24', utc24('created_at')),
  ],
);

export const throttleConfig = sqliteTable(
  'throttle_config',
  {
    plan: text('plan').primaryKey(),
    dailySoftCap: integer('daily_soft_cap').notNull(),
    enabled: integer('enabled').notNull().default(1),
    updatedAt: text('updated_at').notNull(),
  },
  () => [
    check('chk_throttle_config_enabled_bool', sql.raw('enabled IN (0, 1)')),
    check('chk_throttle_config_updated_at_utc24', utc24('updated_at')),
  ],
);

export const leaderboardUserIdentities = sqliteTable(
  'leaderboard_user_identities',
  {
    userId: text('user_id').primaryKey(),
    displayName: text('display_name'),
    avatarUrl: text('avatar_url'),
    updatedAt: text('updated_at').notNull(),
  },
  () => [check('chk_leaderboard_identities_updated_at_utc24', utc24('updated_at'))],
);
