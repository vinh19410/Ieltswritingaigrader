import { Injectable, Logger } from '@nestjs/common';

const BASE_TTL_SECONDS = 300;
const JITTER_MAX_SECONDS = 30;
const STALE_TTL_SECONDS = 600;
const IDENTITY_TTL_SECONDS = 3600;

interface PayloadEntry {
  data: unknown;
  freshExpiresAt: number;
  staleExpiresAt: number;
}

interface RankEntry {
  value: number;
  expiresAt: number;
}

interface IdentityEntry {
  data: { displayName: string; avatarUrl: string | null };
  expiresAt: number;
}

@Injectable()
export class LeaderboardCacheService {
  private readonly logger = new Logger(LeaderboardCacheService.name);
  private readonly payloads = new Map<string, PayloadEntry>();
  private readonly ranks = new Map<string, RankEntry>();
  private readonly identities = new Map<string, IdentityEntry>();

  private getTtlWithJitterSeconds(): number {
    return BASE_TTL_SECONDS + Math.floor(Math.random() * JITTER_MAX_SECONDS);
  }

  private now(): number {
    return Date.now();
  }

  async get<T>(key: string): Promise<{ data: T; isStale: boolean } | null> {
    try {
      const entry = this.payloads.get(key);
      if (!entry) return null;

      const now = this.now();
      if (now < entry.freshExpiresAt) {
        return { data: entry.data as T, isStale: false };
      }
      if (now < entry.staleExpiresAt) {
        return { data: entry.data as T, isStale: true };
      }

      this.payloads.delete(key);
      return null;
    } catch (err) {
      this.logger.warn('In-memory get failed, skipping cache', err);
      return null;
    }
  }

  async set(key: string, data: unknown): Promise<void> {
    try {
      const now = this.now();
      this.payloads.set(key, {
        data,
        freshExpiresAt: now + this.getTtlWithJitterSeconds() * 1000,
        staleExpiresAt: now + STALE_TTL_SECONDS * 1000,
      });
    } catch (err) {
      this.logger.warn('In-memory set failed', err);
    }
  }

  async getUserRank(
    userId: string,
    tab: string,
    period: string,
    task: string,
  ): Promise<number | null> {
    try {
      const key = `leaderboard:rank:${userId}:${tab}:${period}:${task}`;
      const entry = this.ranks.get(key);
      if (entry == null) return null;
      if (this.now() >= entry.expiresAt) {
        this.ranks.delete(key);
        return null;
      }
      return entry.value;
    } catch {
      return null;
    }
  }

  async setUserRank(
    userId: string,
    tab: string,
    period: string,
    task: string,
    rank: number,
  ): Promise<void> {
    try {
      const key = `leaderboard:rank:${userId}:${tab}:${period}:${task}`;
      this.ranks.set(key, {
        value: rank,
        expiresAt: this.now() + this.getTtlWithJitterSeconds() * 1000,
      });
    } catch (err) {
      this.logger.warn('In-memory setUserRank failed', err);
    }
  }

  async getCachedUser(
    userId: string,
  ): Promise<{ displayName: string; avatarUrl: string | null } | null> {
    try {
      const entry = this.identities.get(userId);
      if (entry == null) return null;
      if (this.now() >= entry.expiresAt) {
        this.identities.delete(userId);
        return null;
      }
      return entry.data;
    } catch {
      return null;
    }
  }

  async setCachedUsers(
    users: Map<string, { displayName: string; avatarUrl: string | null }>,
  ): Promise<void> {
    try {
      const expiresAt = this.now() + IDENTITY_TTL_SECONDS * 1000;
      for (const [userId, data] of users) {
        this.identities.set(userId, { data, expiresAt });
      }
    } catch (err) {
      this.logger.warn('In-memory setCachedUsers failed', err);
    }
  }

  /** Test helper: expire only the fresh window while keeping stale readable. */
  forceExpireFresh(key: string): void {
    const entry = this.payloads.get(key);
    if (!entry) return;
    entry.freshExpiresAt = this.now() - 1;
  }

  /** Test helper: expire both fresh and stale windows. */
  forceExpireAll(key: string): void {
    const entry = this.payloads.get(key);
    if (!entry) return;
    entry.freshExpiresAt = this.now() - 1;
    entry.staleExpiresAt = this.now() - 1;
  }
}
