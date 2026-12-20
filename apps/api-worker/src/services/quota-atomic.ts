import { and, eq, sql } from 'drizzle-orm';
import {
  throttleConfig,
  toUtcIso24,
  userDailyQuotas,
  type WriteBuddyD1Db,
} from '@writebuddy/db-d1';
import type { WorkerEnv } from '../env';
import { resolveEffectiveSubscription } from './lazy-subscription';

export const FREE_DAILY_GRADING_LIMIT = 3;
export const DEFAULT_PRO_DAILY_SOFT_CAP = 20;

export interface QuotaStatus {
  remaining: number;
  total: number;
  resetAt: string;
}

export interface ReserveSlotsResult extends QuotaStatus {
  allowed: boolean;
  dateKey: string;
}

export interface RateLimitHeaders {
  'X-RateLimit-Limit': string;
  'X-RateLimit-Remaining': string;
  'X-RateLimit-Reset': string;
}

export function resolveFreeDailyLimit(env?: Pick<WorkerEnv, 'DAILY_GRADING_LIMIT'>): number {
  const raw = env?.DAILY_GRADING_LIMIT?.trim();
  if (!raw) return FREE_DAILY_GRADING_LIMIT;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : FREE_DAILY_GRADING_LIMIT;
}

export function getUtcQuotaWindow(now: Date = new Date()): { dateKey: string; resetAt: string } {
  const dateKey = now.toISOString().slice(0, 10);
  const nextMidnight = new Date(`${dateKey}T00:00:00.000Z`);
  nextMidnight.setUTCDate(nextMidnight.getUTCDate() + 1);
  return { dateKey, resetAt: nextMidnight.toISOString() };
}

export async function resolveDailyCapForUser(
  db: WriteBuddyD1Db,
  userId: string,
  now: Date = new Date(),
  freeDailyLimit: number = FREE_DAILY_GRADING_LIMIT,
): Promise<number> {
  const effective = await resolveEffectiveSubscription(db, userId, now);
  if (!effective.isPro) {
    return freeDailyLimit;
  }

  const configRows = await db
    .select({ dailySoftCap: throttleConfig.dailySoftCap })
    .from(throttleConfig)
    .where(eq(throttleConfig.plan, 'premium'))
    .limit(1);

  const softCap = configRows[0]?.dailySoftCap;
  return typeof softCap === 'number' && Number.isFinite(softCap) && softCap > 0
    ? softCap
    : DEFAULT_PRO_DAILY_SOFT_CAP;
}

/**
 * Pure-read quota lookup (0 D1 writes).
 */
export async function getQuotaForUser(
  db: WriteBuddyD1Db,
  userId: string,
  now: Date = new Date(),
  freeDailyLimit: number = FREE_DAILY_GRADING_LIMIT,
): Promise<QuotaStatus> {
  const { dateKey, resetAt } = getUtcQuotaWindow(now);
  const total = await resolveDailyCapForUser(db, userId, now, freeDailyLimit);

  const rows = await db
    .select({ count: userDailyQuotas.count })
    .from(userDailyQuotas)
    .where(and(eq(userDailyQuotas.userId, userId), eq(userDailyQuotas.date, dateKey)))
    .limit(1);

  const used = rows[0]?.count ?? 0;
  return {
    remaining: Math.max(0, total - used),
    total,
    resetAt,
  };
}

/**
 * Atomic single-statement D1 quota reservation (`INSERT ... ON CONFLICT DO UPDATE ... WHERE ... RETURNING count`).
 */
export async function reserveSlots(
  db: WriteBuddyD1Db,
  userId: string,
  slotCount = 1,
  cap?: number,
  now: Date = new Date(),
  freeDailyLimit: number = FREE_DAILY_GRADING_LIMIT,
): Promise<ReserveSlotsResult> {
  const { dateKey, resetAt } = getUtcQuotaWindow(now);
  const effectiveCap = cap ?? (await resolveDailyCapForUser(db, userId, now, freeDailyLimit));
  const safeTotal = Number.isFinite(effectiveCap) ? Math.max(0, Math.floor(effectiveCap)) : 0;

  if (!Number.isInteger(slotCount) || slotCount < 1 || safeTotal < 1 || slotCount > safeTotal) {
    return { allowed: false, remaining: 0, total: safeTotal, resetAt, dateKey };
  }

  const createdAt = toUtcIso24(now);
  const rows = await db.all<{ count: number }>(
    sql`INSERT INTO user_daily_quotas (user_id, date, count, created_at)
        VALUES (${userId}, ${dateKey}, ${slotCount}, ${createdAt})
        ON CONFLICT (user_id, date) DO UPDATE
          SET count = user_daily_quotas.count + excluded.count
          WHERE user_daily_quotas.count + excluded.count <= ${safeTotal}
        RETURNING count`,
  );

  const row = rows[0];
  if (!row || typeof row.count !== 'number') {
    return { allowed: false, remaining: 0, total: safeTotal, resetAt, dateKey };
  }

  return {
    allowed: true,
    remaining: Math.max(0, safeTotal - row.count),
    total: safeTotal,
    resetAt,
    dateKey,
  };
}

export async function releaseSlots(
  db: WriteBuddyD1Db,
  userId: string,
  dateKey: string,
  slotCount = 1,
): Promise<void> {
  if (!Number.isInteger(slotCount) || slotCount < 1) return;

  await db.run(
    sql`UPDATE user_daily_quotas
        SET count = MAX(0, count - ${slotCount})
        WHERE user_id = ${userId} AND date = ${dateKey}`,
  );
}

export function buildRateLimitHeaders(
  total: number,
  remaining: number,
  resetAt: string | Date,
): RateLimitHeaders {
  return {
    'X-RateLimit-Limit': String(Math.max(0, total)),
    'X-RateLimit-Remaining': String(Math.max(0, remaining)),
    'X-RateLimit-Reset': typeof resetAt === 'string' ? resetAt : resetAt.toISOString(),
  };
}
