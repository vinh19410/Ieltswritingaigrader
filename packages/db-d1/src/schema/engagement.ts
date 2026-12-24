import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
} from 'drizzle-orm/sqlite-core';

const utc24 = (col: string) => sql.raw(`length(${col}) = 24 AND ${col} LIKE '%Z'`);
const nullableUtc24 = (col: string) =>
  sql.raw(`${col} IS NULL OR (length(${col}) = 24 AND ${col} LIKE '%Z')`);

export const submissionShares = sqliteTable(
  'submission_shares',
  {
    id: text('id').primaryKey(),
    shareToken: text('share_token').notNull().unique(),
    submissionId: text('submission_id').notNull().unique(),
    userId: text('user_id').notNull(),
    status: text('status').notNull().default('active'),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  () => [
    check('chk_submission_shares_status', sql.raw("status IN ('active', 'disabled')")),
    check('chk_submission_shares_created_at_utc24', utc24('created_at')),
    check('chk_submission_shares_updated_at_utc24', utc24('updated_at')),
  ],
);

export const shareComments = sqliteTable(
  'share_comments',
  {
    id: text('id').primaryKey(),
    shareId: text('share_id')
      .notNull()
      .references(() => submissionShares.id),
    commenterUserId: text('commenter_user_id').notNull(),
    identityMode: text('identity_mode').notNull(),
    displayName: text('display_name'),
    avatarUrl: text('avatar_url'),
    content: text('content').notNull(),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (t) => [
    index('idx_share_comments_share_created').on(t.shareId, t.createdAt),
    index('idx_share_comments_commenter_user_id').on(t.commenterUserId),
    check('chk_share_comments_identity_mode', sql.raw("identity_mode IN ('public', 'anonymous')")),
    check('chk_share_comments_created_at_utc24', utc24('created_at')),
    check('chk_share_comments_updated_at_utc24', utc24('updated_at')),
  ],
);

export const feedback = sqliteTable(
  'feedback',
  {
    id: text('id').primaryKey(),
    userId: text('user_id'),
    type: text('type').notNull(),
    status: text('status').notNull(),
    message: text('message').notNull(),
    contextJson: text('context_json'),
    createdAt: text('created_at').notNull(),
    processedAt: text('processed_at'),
  },
  (t) => [
    index('idx_feedback_created_at').on(t.createdAt),
    check('chk_feedback_created_at_utc24', utc24('created_at')),
    check('chk_feedback_processed_at_utc24', nullableUtc24('processed_at')),
  ],
);

export const vocabularyCache = sqliteTable(
  'vocabulary_cache',
  {
    word: text('word').notNull(),
    direction: text('direction').notNull(),
    payloadJson: text('payload_json').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.word, t.direction] }),
    check('chk_vocabulary_cache_updated_at_utc24', utc24('updated_at')),
  ],
);

export const emailLeads = sqliteTable(
  'email_leads',
  {
    email: text('email').primaryKey(),
    primarySource: text('primary_source').notNull(),
    submissionCount: integer('submission_count').notNull().default(1),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  () => [
    check('chk_email_leads_created_at_utc24', utc24('created_at')),
    check('chk_email_leads_updated_at_utc24', utc24('updated_at')),
  ],
);

export const emailLeadSources = sqliteTable(
  'email_lead_sources',
  {
    email: text('email')
      .notNull()
      .references(() => emailLeads.email),
    source: text('source').notNull(),
  },
  (t) => [primaryKey({ columns: [t.email, t.source] })],
);
