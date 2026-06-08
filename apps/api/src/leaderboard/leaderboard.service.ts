import { Injectable, Inject, Logger } from '@nestjs/common';
import { Db } from 'mongodb';
import { ConfigService } from '@nestjs/config';
import { createClerkClient } from '@clerk/backend';
import { MONGO_DB } from '../database/database.constants';
import { LeaderboardCacheService } from './leaderboard-cache.service';
import {
  buildHighestBandPipeline,
  buildMostImprovedPipeline,
  buildMostActivePipeline,
  getDateFilterForPeriod,
  buildTaskMatchStage,
} from './leaderboard-aggregation-builder';
import type { LeaderboardQuery, LeaderboardEntry, LeaderboardResponse } from '@writebuddy/contracts';

@Injectable()
export class LeaderboardService {
  private readonly logger = new Logger(LeaderboardService.name);
  private readonly clerkClient: ReturnType<typeof createClerkClient>;

  constructor(
    @Inject(MONGO_DB) private readonly db: Db,
    private readonly cache: LeaderboardCacheService,
    private readonly configService: ConfigService,
  ) {
    this.clerkClient = createClerkClient({
      secretKey: this.configService.getOrThrow<string>('CLERK_SECRET_KEY'),
    });
  }

  async getLeaderboard(query: LeaderboardQuery, userId?: string): Promise<LeaderboardResponse> {
    const { tab, period, task, skip, limit } = query;
    const cacheKey = `leaderboard:${tab}:${period}:${task}:${skip}:${limit}`;

    const cached = await this.cache.get<{ entries: any[]; total: number }>(cacheKey);
    if (cached && !cached.isStale) {
      const entries = await this.resolveEntries(cached.data.entries, skip);
      const currentUser = userId ? await this.getCurrentUserPosition(userId, query) : null;
      return { entries, currentUser, total: cached.data.total };
    }

    if (cached?.isStale) {
      this.refreshCache(cacheKey, query).catch((err) =>
        this.logger.warn('Background refresh failed', err),
      );
      const entries = await this.resolveEntries(cached.data.entries, skip);
      const currentUser = userId ? await this.getCurrentUserPosition(userId, query) : null;
      return { entries, currentUser, total: cached.data.total };
    }

    const raw = await this.runAggregation(query);
    await this.cache.set(cacheKey, raw);

    const entries = await this.resolveEntries(raw.entries, skip);
    const currentUser = userId ? await this.getCurrentUserPosition(userId, query) : null;
    return { entries, currentUser, total: raw.total };
  }

  private async runAggregation(query: LeaderboardQuery): Promise<{ entries: any[]; total: number }> {
    const { tab, period, task, skip, limit } = query;
    let pipeline: any[];

    switch (tab) {
      case 'highest_band':
        pipeline = buildHighestBandPipeline(period, task, skip, limit);
        break;
      case 'most_improved':
        pipeline = buildMostImprovedPipeline(period, task, skip, limit);
        break;
      case 'most_active':
        pipeline = buildMostActivePipeline(period, task, skip, limit);
        break;
    }

    const [result] = await this.db
      .collection('grading_results')
      .aggregate(pipeline, { maxTimeMS: 10_000 })
      .toArray();

    const data = result?.data ?? [];
    const total = result?.total?.[0]?.count ?? 0;

    return { entries: data, total };
  }

  private async resolveEntries(rawEntries: any[], skip: number): Promise<LeaderboardEntry[]> {
    if (rawEntries.length === 0) return [];

    const userIds = rawEntries.map((e: any) => e._id);
    const identities = await this.resolveUserIdentities(userIds);

    return rawEntries.map((entry: any, idx: number) => {
      const identity = identities.get(entry._id);
      return {
        rank: skip + idx + 1,
        userId: entry._id,
        displayName: identity?.displayName ?? 'Anonymous',
        avatarUrl: identity?.avatarUrl ?? null,
        value: entry.maxBand ?? entry.improvement ?? entry.totalSubmissions,
        totalSubmissions: entry.totalSubmissions,
      };
    });
  }

  private async getCurrentUserPosition(
    userId: string,
    query: LeaderboardQuery,
  ): Promise<LeaderboardEntry | null> {
    const { tab, period, task } = query;

    const cachedRank = await this.cache.getUserRank(userId, tab, period, task);
    if (cachedRank !== null && cachedRank === 0) return null;

    const userPipeline = this.buildUserRankPipeline(userId, tab, period, task);
    const [userResult] = await this.db
      .collection('grading_results')
      .aggregate(userPipeline, { maxTimeMS: 5_000 })
      .toArray();

    const userData = userResult?.userData?.[0];
    if (!userData) {
      await this.cache.setUserRank(userId, tab, period, task, 0);
      return null;
    }

    const rank = (userResult.higherCount?.length ?? 0) + 1;
    await this.cache.setUserRank(userId, tab, period, task, rank);

    const identities = await this.resolveUserIdentities([userId]);
    const identity = identities.get(userId);

    return {
      rank,
      userId,
      displayName: identity?.displayName ?? 'Anonymous',
      avatarUrl: identity?.avatarUrl ?? null,
      value: userData.maxBand ?? userData.improvement ?? userData.totalSubmissions,
      totalSubmissions: userData.totalSubmissions,
    };
  }

  private buildUserRankPipeline(userId: string, tab: string, period: string, task: string): any[] {
    const matchStage: Record<string, any> = {
      ...getDateFilterForPeriod(period as any),
      ...buildTaskMatchStage(task as any),
    };

    if (tab === 'most_active') {
      matchStage.overallBand = { $gte: 4.0 };
    }

    const baseMatch = Object.keys(matchStage).length > 0 ? [{ $match: matchStage }] : [];

    if (tab === 'highest_band') {
      return [
        ...baseMatch,
        { $group: { _id: '$userId', maxBand: { $max: '$overallBand' }, totalSubmissions: { $sum: 1 } } },
        { $match: { totalSubmissions: { $gte: 3 } } },
        {
          $facet: {
            userData: [{ $match: { _id: userId } }],
            higherCount: [
              { $match: { _id: { $ne: userId } } },
              {
                $lookup: {
                  from: 'grading_results',
                  let: {},
                  pipeline: [
                    ...baseMatch,
                    { $match: { userId } },
                    { $group: { _id: null, maxBand: { $max: '$overallBand' }, totalSubmissions: { $sum: 1 } } },
                  ],
                  as: 'currentUser',
                },
              },
            ],
          },
        },
      ];
    }

    // Simplified: count higher-ranked users
    if (tab === 'most_improved') {
      return [
        ...baseMatch,
        { $sort: { gradedAt: 1 } },
        { $group: { _id: '$userId', firstBand: { $first: '$overallBand' }, lastBand: { $last: '$overallBand' }, totalSubmissions: { $sum: 1 } } },
        { $match: { totalSubmissions: { $gte: 2 } } },
        { $addFields: { improvement: { $subtract: ['$lastBand', '$firstBand'] } } },
        { $match: { improvement: { $gte: 0 } } },
        {
          $facet: {
            userData: [{ $match: { _id: userId } }],
            higherCount: [
              {
                $match: { _id: { $ne: userId } },
              },
            ],
          },
        },
      ];
    }

    // most_active
    return [
      ...baseMatch,
      { $group: { _id: '$userId', totalSubmissions: { $sum: 1 } } },
      { $match: { totalSubmissions: { $gte: 3 } } },
      {
        $facet: {
          userData: [{ $match: { _id: userId } }],
          higherCount: [{ $match: { _id: { $ne: userId } } }],
        },
      },
    ];
  }

  private async resolveUserIdentities(
    userIds: string[],
  ): Promise<Map<string, { displayName: string; avatarUrl: string | null }>> {
    const result = new Map<string, { displayName: string; avatarUrl: string | null }>();
    const uncached: string[] = [];

    for (const id of userIds) {
      const cached = await this.cache.getCachedUser(id);
      if (cached) {
        result.set(id, cached);
      } else {
        uncached.push(id);
      }
    }

    if (uncached.length > 0) {
      try {
        const batchSize = 100;
        const newUsers = new Map<string, { displayName: string; avatarUrl: string | null }>();

        for (let i = 0; i < uncached.length; i += batchSize) {
          const batch = uncached.slice(i, i + batchSize);
          const response = await this.clerkClient.users.getUserList({ userId: batch, limit: batchSize });

          for (const user of response.data) {
            const displayName =
              [user.firstName, user.lastName].filter(Boolean).join(' ') ||
              user.username ||
              user.primaryEmailAddress?.emailAddress?.split('@')[0] ||
              'Anonymous';
            const avatarUrl = user.imageUrl ?? null;
            const entry = { displayName, avatarUrl };
            result.set(user.id, entry);
            newUsers.set(user.id, entry);
          }
        }

        // Fill missing users – check local identity store before falling back to Anonymous
        const clerkMissing = uncached.filter((id) => !result.has(id));
        if (clerkMissing.length > 0) {
          const localIdentities = await this.db
            .collection('leaderboard_user_identities')
            .find({ userId: { $in: clerkMissing } })
            .toArray();
          const localMap = new Map(localIdentities.map((u: any) => [u.userId, u]));

          for (const id of clerkMissing) {
            const local = localMap.get(id);
            const entry = local
              ? { displayName: local.displayName, avatarUrl: local.avatarUrl ?? null }
              : { displayName: 'Anonymous', avatarUrl: null };
            result.set(id, entry);
            newUsers.set(id, entry);
          }
        }

        await this.cache.setCachedUsers(newUsers);
      } catch (err) {
        this.logger.warn('Clerk user resolution failed', err);
        for (const id of uncached) {
          if (!result.has(id)) {
            result.set(id, { displayName: 'Anonymous', avatarUrl: null });
          }
        }
      }
    }

    return result;
  }

  private async refreshCache(cacheKey: string, query: LeaderboardQuery): Promise<void> {
    const raw = await this.runAggregation(query);
    await this.cache.set(cacheKey, raw);
  }
}
