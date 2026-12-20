import { eq } from 'drizzle-orm';
import type { UpdateUserSettingsRequest, UserSettings } from '@writebuddy/contracts';
import { toUtcIso24, userSettings, type WriteBuddyD1Db } from '@writebuddy/db-d1';

export async function getUserSettings(
  db: WriteBuddyD1Db,
  userId: string,
): Promise<UserSettings> {
  const rows = await db
    .select({
      targetBand: userSettings.targetBand,
      currentBand: userSettings.currentBand,
      onboardingCompleted: userSettings.onboardingCompleted,
      emailGradingPdf: userSettings.emailGradingPdf,
    })
    .from(userSettings)
    .where(eq(userSettings.userId, userId))
    .limit(1);

  const row = rows[0];
  if (!row) {
    return {
      targetBand: null,
      currentBand: null,
      onboardingCompleted: false,
      emailGradingPdf: true,
    };
  }

  return {
    targetBand: row.targetBand ?? null,
    currentBand: row.currentBand ?? null,
    onboardingCompleted: row.onboardingCompleted === 1,
    emailGradingPdf: row.emailGradingPdf !== 0,
  };
}

export async function updateUserSettings(
  db: WriteBuddyD1Db,
  userId: string,
  data: UpdateUserSettingsRequest,
  now: Date = new Date(),
): Promise<UserSettings> {
  const updatedAt = toUtcIso24(now);
  const updateSet: Partial<typeof userSettings.$inferInsert> = { updatedAt };

  if (data.targetBand !== undefined) updateSet.targetBand = data.targetBand;
  if (data.currentBand !== undefined) updateSet.currentBand = data.currentBand;
  if (data.emailGradingPdf !== undefined) {
    updateSet.emailGradingPdf = data.emailGradingPdf ? 1 : 0;
  }

  await db
    .insert(userSettings)
    .values({
      userId,
      targetBand: data.targetBand ?? null,
      currentBand: data.currentBand ?? null,
      emailGradingPdf: data.emailGradingPdf === undefined ? 1 : data.emailGradingPdf ? 1 : 0,
      onboardingCompleted: 0,
      onboardingJson: null,
      updatedAt,
    })
    .onConflictDoUpdate({
      target: userSettings.userId,
      set: updateSet,
    });

  return getUserSettings(db, userId);
}
