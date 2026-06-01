import { Injectable, Inject } from '@nestjs/common';
import { Db } from 'mongodb';
import { MONGO_DB } from '../database/database.constants';
import type { UserSettings, UpdateUserSettingsRequest } from '@ielts-writing-ai-grader/contracts';

@Injectable()
export class UserSettingsService {
  constructor(@Inject(MONGO_DB) private readonly db: Db) {}

  async getSettings(userId: string): Promise<UserSettings> {
    const doc = await this.db.collection('user_settings').findOne({ userId });
    if (!doc) {
      return { targetBand: null, currentBand: null, onboardingCompleted: false };
    }
    return {
      targetBand: doc.targetBand ?? null,
      currentBand: doc.currentBand ?? null,
      onboardingCompleted: doc.onboardingCompleted ?? false,
    };
  }

  async updateSettings(userId: string, data: UpdateUserSettingsRequest): Promise<UserSettings> {
    const setFields: Record<string, unknown> = { updatedAt: new Date() };
    if (data.targetBand !== undefined) setFields.targetBand = data.targetBand;
    if (data.currentBand !== undefined) setFields.currentBand = data.currentBand;

    await this.db.collection('user_settings').updateOne(
      { userId },
      { $set: setFields },
      { upsert: true },
    );
    return this.getSettings(userId);
  }
}
