import { Injectable, Inject, Logger } from '@nestjs/common';
import Redis from 'ioredis';

const BASE_TTL = 300;
const JITTER_MAX = 30;
const STALE_TTL = 600;

export const LEADERBOARD_REDIS = 'LEADERBOARD_REDIS';

@Injectable()
export class LeaderboardCacheService {
  private readonly logger = new Logger(LeaderboardCacheService.name);

  constructor(@Inject(LEADERBOARD_REDIS) private readonly redis: Redis) {}

  private getTtlWithJitter(): number {
    return BASE_TTL + Math.floor(Math.random() * JITTER_MAX);
  }

  async get<T>(key: string): Promise<{ data: T; isStale: boolean } | null> {
    try {
      const fresh = await this.redis.get(key);
      if (fresh) return { data: JSON.parse(fresh), isStale: false };

      const stale = await this.redis.get(`${key}:stale`);
      if (stale) return { data: JSON.parse(stale), isStale: true };

      return null;
    } catch (err) {
      this.logger.warn('Redis get failed, skipping cache', err);
      return null;
    }
  }

  async set(key: string, data: unknown): Promise<void> {
    try {
      const json = JSON.stringify(data);
      const ttl = this.getTtlWithJitter();
      await this.redis.set(key, json, 'EX', ttl);
      await this.redis.set(`${key}:stale`, json, 'EX', STALE_TTL);
    } catch (err) {
      this.logger.warn('Redis set failed', err);
    }
  }

  async getUserRank(userId: string, tab: string, period: string, task: string): Promise<number | null> {
    try {
      const key = `leaderboard:rank:${userId}:${tab}:${period}:${task}`;
      const val = await this.redis.get(key);
      return val ? parseInt(val, 10) : null;
    } catch {
      return null;
    }
  }

  async setUserRank(userId: string, tab: string, period: string, task: string, rank: number): Promise<void> {
    try {
      const key = `leaderboard:rank:${userId}:${tab}:${period}:${task}`;
      await this.redis.set(key, String(rank), 'EX', this.getTtlWithJitter());
    } catch (err) {
      this.logger.warn('Redis setUserRank failed', err);
    }
  }

  async getCachedUser(userId: string): Promise<{ displayName: string; avatarUrl: string | null } | null> {
    try {
      const val = await this.redis.get(`clerk_user:${userId}`);
      return val ? JSON.parse(val) : null;
    } catch {
      return null;
    }
  }

  async setCachedUsers(users: Map<string, { displayName: string; avatarUrl: string | null }>): Promise<void> {
    try {
      const pipeline = this.redis.pipeline();
      for (const [userId, data] of users) {
        pipeline.set(`clerk_user:${userId}`, JSON.stringify(data), 'EX', 3600);
      }
      await pipeline.exec();
    } catch (err) {
      this.logger.warn('Redis setCachedUsers failed', err);
    }
  }
}
