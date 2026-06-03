import { Injectable, Inject } from '@nestjs/common';
import { Db } from 'mongodb';
import { MONGO_DB } from '../database/database.constants';
import { FREE_DAILY_GRADING_LIMIT } from './quota.constants';

interface QuotaCheckResult {
  allowed: boolean;
  remaining: number;
  resetAt: Date;
}

@Injectable()
export class QuotaService {
  private readonly collection;

  constructor(@Inject(MONGO_DB) private readonly db: Db) {
    this.collection = this.db.collection('user_daily_quotas');
  }

  async ensureIndexes(): Promise<void> {
    await this.collection.createIndex(
      { userId: 1, date: 1 },
      { unique: true },
    );
    await this.collection.createIndex({ createdAt: 1 }, { expireAfterSeconds: 7 * 24 * 60 * 60 });
  }

  async reserveSlot(userId: string): Promise<QuotaCheckResult> {
    const now = new Date();
    const dateKey = now.toISOString().slice(0, 10);
    const resetAt = new Date(`${dateKey}T00:00:00.000Z`);
    resetAt.setUTCDate(resetAt.getUTCDate() + 1);

    const result = await this.collection.findOneAndUpdate(
      { userId, date: dateKey, count: { $lt: FREE_DAILY_GRADING_LIMIT } },
      {
        $inc: { count: 1 },
        $setOnInsert: { createdAt: now },
      },
      { upsert: true, returnDocument: 'after' },
    );

    if (!result) {
      return { allowed: false, remaining: 0, resetAt };
    }

    const count = (result as unknown as { count: number }).count;
    return {
      allowed: true,
      remaining: FREE_DAILY_GRADING_LIMIT - count,
      resetAt,
    };
  }

  async getUsage(userId: string): Promise<{ used: number; remaining: number; total: number; resetAt: Date }> {
    const now = new Date();
    const dateKey = now.toISOString().slice(0, 10);
    const resetAt = new Date(`${dateKey}T00:00:00.000Z`);
    resetAt.setUTCDate(resetAt.getUTCDate() + 1);

    const doc = await this.collection.findOne({ userId, date: dateKey });
    const used = doc ? (doc as unknown as { count: number }).count : 0;

    return {
      used,
      remaining: Math.max(0, FREE_DAILY_GRADING_LIMIT - used),
      total: FREE_DAILY_GRADING_LIMIT,
      resetAt,
    };
  }

  async releaseSlot(userId: string): Promise<void> {
    const dateKey = new Date().toISOString().slice(0, 10);
    await this.collection.updateOne(
      { userId, date: dateKey, count: { $gt: 0 } },
      { $inc: { count: -1 } },
    );
  }
}
