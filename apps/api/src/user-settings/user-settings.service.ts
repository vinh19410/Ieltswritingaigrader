import { Injectable, Inject } from '@nestjs/common';
import { Db } from 'mongodb';
import { MONGO_DB } from '../database/database.constants';
import type { UserSettings, UpdateUserSettingsRequest } from '@writebuddy/contracts';

@Injectable()
export class UserSettingsService {
  constructor(@Inject(MONGO_DB) private readonly db: Db) {}

  async getSettings(userId: string): Promise<UserSettings> {
    const doc = await this.db.collection('user_settings').findOne({ userId });
    if (!doc) {
      return {
        targetBand: null,
        currentBand: null,
        onboardingCompleted: false,
        // New/missing users are opted in; only an explicit stored false opts out.
        emailGradingPdf: true,
      };
    }
    return {
      targetBand: doc.targetBand ?? null,
      currentBand: doc.currentBand ?? null,
      onboardingCompleted: doc.onboardingCompleted ?? false,
      // Default true when the field is missing; a deliberately stored false is preserved.
      emailGradingPdf: doc.emailGradingPdf ?? true,
    };
  }

  async updateSettings(userId: string, data: UpdateUserSettingsRequest): Promise<UserSettings> {
    const setFields: Record<string, unknown> = { updatedAt: new Date() };
    if (data.targetBand !== undefined) setFields.targetBand = data.targetBand;
    if (data.currentBand !== undefined) setFields.currentBand = data.currentBand;
    if (data.emailGradingPdf !== undefined) setFields.emailGradingPdf = data.emailGradingPdf;

    await this.db.collection('user_settings').updateOne(
      { userId },
      { $set: setFields },
      { upsert: true },
    );
    return this.getSettings(userId);
  }
}
