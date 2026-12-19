import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  sqliteTable,
  text,
} from 'drizzle-orm/sqlite-core';

const utc24 = (col: string) => sql.raw(`length(${col}) = 24 AND ${col} LIKE '%Z'`);
const nullableUtc24 = (col: string) =>
  sql.raw(`${col} IS NULL OR (length(${col}) = 24 AND ${col} LIKE '%Z')`);

export const subscriptions = sqliteTable(
  'subscriptions',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull().unique(),
    tier: text('tier').notNull(),
    period: text('period').notNull(),
    status: text('status').notNull(),
    startDate: text('start_date').notNull(),
    endDate: text('end_date').notNull(),
    autoRenew: integer('auto_renew').notNull().default(1),
    lastReminderSent: text('last_reminder_sent'),
    updatedAt: text('updated_at').notNull(),
  },
  (t) => [
    index('idx_subscriptions_status_end_date').on(t.status, t.endDate),
    check('chk_subscriptions_auto_renew_bool', sql.raw('auto_renew IN (0, 1)')),
    check('chk_subscriptions_start_date_utc24', utc24('start_date')),
    check('chk_subscriptions_end_date_utc24', utc24('end_date')),
    check('chk_subscriptions_last_reminder_utc24', nullableUtc24('last_reminder_sent')),
    check('chk_subscriptions_updated_at_utc24', utc24('updated_at')),
  ],
);

export const orders = sqliteTable(
  'orders',
  {
    id: text('id').primaryKey(),
    orderCode: text('order_code').notNull().unique(),
    userId: text('user_id').notNull(),
    tier: text('tier').notNull(),
    period: text('period').notNull(),
    amount: integer('amount').notNull(),
    status: text('status').notNull(),
    expiresAt: text('expires_at').notNull(),
    completedAt: text('completed_at'),
    createdAt: text('created_at').notNull(),
  },
  (t) => [
    index('idx_orders_user_status').on(t.userId, t.status),
    index('idx_orders_status_expires_at').on(t.status, t.expiresAt),
    check('chk_orders_expires_at_utc24', utc24('expires_at')),
    check('chk_orders_completed_at_utc24', nullableUtc24('completed_at')),
    check('chk_orders_created_at_utc24', utc24('created_at')),
  ],
);

export const transactions = sqliteTable(
  'transactions',
  {
    id: text('id').primaryKey(),
    sepayId: text('sepay_id').notNull().unique(),
    userId: text('user_id'),
    orderId: text('order_id').references(() => orders.id),
    orderCode: text('order_code'),
    amount: integer('amount').notNull(),
    status: text('status').notNull(),
    transactionDate: text('transaction_date').notNull(),
    rawPayloadJson: text('raw_payload_json').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (t) => [
    index('idx_transactions_user_date').on(t.userId, t.transactionDate),
    index('idx_transactions_order_id').on(t.orderId),
    check(
      'chk_transactions_status',
      sql.raw("status IN ('received', 'activated', 'unmatched', 'manual_review')"),
    ),
    check('chk_transactions_date_utc24', utc24('transaction_date')),
    check('chk_transactions_updated_at_utc24', utc24('updated_at')),
  ],
);
