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
      return { targetBand: null };
    }
    return { targetBand: doc.targetBand ?? null };
  }

  async updateSettings(userId: string, data: UpdateUserSettingsRequest): Promise<UserSettings> {
    await this.db.collection('user_settings').updateOne(
      { userId },
      { $set: { targetBand: data.targetBand, updatedAt: new Date() } },
      { upsert: true },
    );
    return { targetBand: data.targetBand };
  }
}
