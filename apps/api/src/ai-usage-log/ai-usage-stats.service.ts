import { Injectable, Inject } from '@nestjs/common';
import { Db } from 'mongodb';
import { MONGO_DB } from '../database/database.constants';
import { computeCost } from './model-pricing';
import type { UsageStatsResponse, UsageStatEntry } from '@ielts-writing-ai-grader/contracts';

@Injectable()
export class AiUsageStatsService {
  constructor(@Inject(MONGO_DB) private readonly db: Db) {}

  async getStats(from?: string, to?: string, model?: string): Promise<UsageStatsResponse> {
    const matchStage: Record<string, unknown> = {};

    if (from || to) {
      const createdAt: Record<string, Date> = {};
      if (from) createdAt.$gte = new Date(from);
      if (to) createdAt.$lte = new Date(to);
      matchStage.createdAt = createdAt;
    }

    if (model) {
      matchStage.model = model;
    }

    const pipeline = [
      ...(Object.keys(matchStage).length > 0 ? [{ $match: matchStage }] : []),
      {
        $group: {
          _id: {
            date: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            model: '$model',
          },
          callCount: { $sum: 1 },
          promptTokens: { $sum: '$promptTokens' },
          completionTokens: { $sum: '$completionTokens' },
          totalTokens: { $sum: '$totalTokens' },
        },
      },
      { $sort: { '_id.date': -1 as const } },
    ];

    const rows = await this.db.collection('ai_usage_logs').aggregate(pipeline).toArray();

    const stats: UsageStatEntry[] = rows.map((row) => ({
      date: row._id.date,
      model: row._id.model,
      callCount: row.callCount,
      promptTokens: row.promptTokens,
      completionTokens: row.completionTokens,
      totalTokens: row.totalTokens,
      estimatedCostUsd: computeCost(row._id.model, row.promptTokens, row.completionTokens),
    }));

    const totals = stats.reduce(
      (acc, s) => ({
        callCount: acc.callCount + s.callCount,
        totalTokens: acc.totalTokens + s.totalTokens,
        estimatedCostUsd: acc.estimatedCostUsd + s.estimatedCostUsd,
      }),
      { callCount: 0, totalTokens: 0, estimatedCostUsd: 0 },
    );

    return { stats, totals };
  }
}
