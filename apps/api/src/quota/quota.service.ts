import { Injectable, Inject } from '@nestjs/common';
import { Db } from 'mongodb';
import { MONGO_DB } from '../database/database.constants';
import { FREE_DAILY_GRADING_LIMIT } from './quota.constants';

interface QuotaCheckResult {
  allowed: boolean;
  remaining: number;
  resetAt: Date;
  dateKey: string;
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

  async reserveSlots(userId: string, slotCount = 1): Promise<QuotaCheckResult> {
    const now = new Date();
    const dateKey = now.toISOString().slice(0, 10);
    const resetAt = new Date(`${dateKey}T00:00:00.000Z`);
    resetAt.setUTCDate(resetAt.getUTCDate() + 1);
    const maxExistingCount = FREE_DAILY_GRADING_LIMIT - slotCount;

    if (slotCount < 1 || maxExistingCount < 0) {
      return { allowed: false, remaining: 0, resetAt, dateKey };
    }

    let result;
    try {
      result = await this.collection.findOneAndUpdate(
        { userId, date: dateKey, count: { $lte: maxExistingCount } },
        {
          $inc: { count: slotCount },
          $setOnInsert: { createdAt: now },
        },
        { upsert: true, returnDocument: 'after' },
      );
    } catch (err) {
      if (isDuplicateKeyError(err)) {
        return { allowed: false, remaining: 0, resetAt, dateKey };
      }
      throw err;
    }

    if (!result) {
      return { allowed: false, remaining: 0, resetAt, dateKey };
    }

    const count = (result as unknown as { count: number }).count;
    return {
      allowed: true,
      remaining: FREE_DAILY_GRADING_LIMIT - count,
      resetAt,
      dateKey,
    };
  }

  async reserveSlot(userId: string): Promise<QuotaCheckResult> {
    return this.reserveSlots(userId, 1);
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

  async releaseSlots(userId: string, slotCount = 1, dateKey = new Date().toISOString().slice(0, 10)): Promise<void> {
    if (slotCount < 1) return;

    await this.collection.updateOne(
      { userId, date: dateKey, count: { $gt: 0 } },
      [
        {
          $set: {
            count: { $max: [0, { $subtract: ['$count', slotCount] }] },
          },
        },
      ],
    );
  }

  async releaseSlot(userId: string): Promise<void> {
    return this.releaseSlots(userId, 1);
  }
}

function isDuplicateKeyError(err: unknown): boolean {
  return typeof err === 'object' && err !== null && 'code' in err && (err as { code?: number }).code === 11000;
}
