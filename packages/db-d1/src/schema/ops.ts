import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';

const utc24 = (col: string) => sql.raw(`length(${col}) = 24 AND ${col} LIKE '%Z'`);

export const aiUsageLogs = sqliteTable(
  'ai_usage_logs',
  {
    id: text('id').primaryKey(),
    userId: text('user_id'),
    type: text('type').notNull(),
    referenceId: text('reference_id'),
    model: text('model').notNull(),
    promptTokens: integer('prompt_tokens').notNull(),
    completionTokens: integer('completion_tokens').notNull(),
    totalTokens: integer('total_tokens').notNull(),
    error: text('error'),
    createdAt: text('created_at').notNull(),
  },
  (t) => [
    index('idx_ai_usage_logs_user_created').on(t.userId, t.createdAt),
    index('idx_ai_usage_logs_created_model').on(t.createdAt, t.model),
    check('chk_ai_usage_logs_created_at_utc24', utc24('created_at')),
  ],
);

export const telemetryWaitEvents = sqliteTable(
  'telemetry_wait_events',
  {
    id: text('id').primaryKey(),
    userId: text('user_id'),
    kind: text('kind').notNull(),
    payloadJson: text('payload_json').notNull(),
    createdAt: text('created_at').notNull(),
  },
  (t) => [
    index('idx_telemetry_wait_events_created_at').on(t.createdAt),
    check('chk_telemetry_wait_events_created_at_utc24', utc24('created_at')),
  ],
);

export const gradingEmailDailyCounters = sqliteTable(
  'grading_email_daily_counters',
  {
    userId: text('user_id').notNull(),
    dateKey: text('date_key').notNull(),
    count: integer('count').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.userId, t.dateKey] })],
);

export const gradingEmailSends = sqliteTable(
  'grading_email_sends',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    sendKey: text('send_key').notNull(),
    status: text('status').notNull(),
    errorMessage: text('error_message'),
    createdAt: text('created_at').notNull(),
  },
  (t) => [
    uniqueIndex('uq_grading_email_sends_user_key').on(t.userId, t.sendKey),
    check('chk_grading_email_sends_created_at_utc24', utc24('created_at')),
  ],
);
