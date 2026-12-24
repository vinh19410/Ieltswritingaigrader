import { eq, sql } from 'drizzle-orm';
import type { AdminUserPlan } from '@writebuddy/contracts';
import { essays, writingQuestions, type WriteBuddyD1Db } from '@writebuddy/db-d1';
import { resolveEffectiveSubscriptionRecord } from '@writebuddy/domain/subscription';

interface SubscriptionSqlRow {
  user_id: string;
  tier: string;
  status: string;
  end_date: string;
}

interface UserTierSqlRow {
  auth_user_id: string;
  tier: string;
}

/**
 * Pure-read batch subscription resolver (0 D1 writes) using `json_each(?1)` (1 bound param).
 * Mirrors `resolveEffectiveSubscription()`: reads `subscriptions` first, falls back to `users.tier`.
 */
export async function loadEffectivePlansByUserIds(
  db: WriteBuddyD1Db,
  userIds: string[],
  now: Date = new Date(),
): Promise<Map<string, AdminUserPlan>> {
  const map = new Map<string, AdminUserPlan>();
  if (userIds.length === 0) return map;

  const idsJson = JSON.stringify(userIds);
  const [subRows, userRows] = await Promise.all([
    db.all<SubscriptionSqlRow>(sql`
      SELECT s.user_id, s.tier, s.status, s.end_date
      FROM subscriptions s
      INNER JOIN json_each(${idsJson}) f ON f.value = s.user_id
    `),
    db.all<UserTierSqlRow>(sql`
      SELECT u.auth_user_id, u.tier
      FROM users u
      INNER JOIN json_each(${idsJson}) f ON f.value = u.auth_user_id
    `),
  ]);

  for (const row of userRows) {
    const rawTier = row.tier?.trim();
    map.set(row.auth_user_id, {
      tier: rawTier && rawTier.length > 0 ? rawTier : 'free',
      status: null,
      endDate: null,
    });
  }

  for (const sub of subRows) {
    const effective = resolveEffectiveSubscriptionRecord(
      { tier: sub.tier, status: sub.status, endDate: sub.end_date },
      now,
    );
    map.set(sub.user_id, {
      tier: effective.effectiveTier,
      status: effective.effectiveStatus,
      endDate: sub.end_date,
    });
  }

  return map;
}

export async function hasEssaysForUser(db: WriteBuddyD1Db, userId: string): Promise<boolean> {
  const rows = await db
    .select({ id: essays.id })
    .from(essays)
    .where(eq(essays.userId, userId))
    .limit(1);
  return rows.length > 0;
}

export async function findQuestionImageUrl(
  db: WriteBuddyD1Db,
  questionId: string,
): Promise<string | null> {
  const rows = await db
    .select({ sourceImageUrl: writingQuestions.sourceImageUrl })
    .from(writingQuestions)
    .where(eq(writingQuestions.id, questionId))
    .limit(1);
  const url = rows[0]?.sourceImageUrl?.trim();
  return url && url.length > 0 ? url : null;
}
