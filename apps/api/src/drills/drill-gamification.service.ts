import { Injectable, Inject, Logger } from '@nestjs/common';
import { Db } from 'mongodb';
import { MONGO_DB } from '../database/database.constants';

const BADGE_DEFINITIONS = [
  { id: 'first_drill', name: 'First Steps', description: 'Complete your first drill', icon: 'trophy', condition: (s: Stats) => s.totalDrillsCompleted >= 1 },
  { id: 'ten_drills', name: 'Getting Warmed Up', description: 'Complete 10 drills', icon: 'flame', condition: (s: Stats) => s.totalDrillsCompleted >= 10 },
  { id: 'fifty_drills', name: 'Drill Sergeant', description: 'Complete 50 drills', icon: 'medal', condition: (s: Stats) => s.totalDrillsCompleted >= 50 },
  { id: 'hundred_drills', name: 'Century Club', description: 'Complete 100 drills', icon: 'award', condition: (s: Stats) => s.totalDrillsCompleted >= 100 },
  { id: 'streak_7', name: 'Week Warrior', description: '7-day streak', icon: 'zap', condition: (s: Stats) => s.currentStreak >= 7 },
  { id: 'streak_30', name: 'Monthly Master', description: '30-day streak', icon: 'star', condition: (s: Stats) => s.currentStreak >= 30 },
  { id: 'level_5', name: 'Rising Star', description: 'Reach level 5', icon: 'trending-up', condition: (s: Stats) => s.level >= 5 },
  { id: 'level_10', name: 'Expert', description: 'Reach level 10', icon: 'crown', condition: (s: Stats) => s.level >= 10 },
  { id: 'perfect_10', name: 'Perfect Ten', description: '10 correct answers in a row', icon: 'check-circle', condition: (s: Stats) => s.correctStreak >= 10 },
];

interface Stats {
  totalDrillsCompleted: number;
  currentStreak: number;
  level: number;
  correctStreak: number;
}

@Injectable()
export class DrillGamificationService {
  private readonly logger = new Logger(DrillGamificationService.name);

  constructor(@Inject(MONGO_DB) private readonly db: Db) {}

  async awardXp(userId: string, difficulty: number, isCorrect: boolean): Promise<number> {
    const stats = await this.getStats(userId);
    const streakBonus = stats ? Math.min(stats.currentStreak * 5, 50) : 0;

    let baseXp: number;
    if (isCorrect) {
      baseXp = difficulty <= 2 ? 10 : difficulty <= 4 ? 20 : 30;
    } else {
      baseXp = 2;
    }

    const totalXp = baseXp + (isCorrect ? streakBonus : 0);
    const newTotalXp = (stats?.xp ?? 0) + totalXp;
    const newLevel = Math.floor(Math.sqrt(newTotalXp / 100));

    await this.db.collection('drill_user_stats').updateOne(
      { userId },
      {
        $inc: { xp: totalXp, totalDrillsCompleted: 1 },
        $set: { level: newLevel },
        $setOnInsert: {
          userId,
          currentStreak: 0,
          longestStreak: 0,
          badges: [],
          categoryMastery: {},
        },
      },
      { upsert: true },
    );

    return totalXp;
  }

  async updateStreak(userId: string): Promise<void> {
    const stats = await this.db.collection('drill_user_stats').findOne({ userId });
    if (!stats) return;

    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);

    const lastDrill = stats.lastDrillDate ? new Date(stats.lastDrillDate as Date) : null;
    if (lastDrill) lastDrill.setUTCHours(0, 0, 0, 0);

    let newStreak: number;
    if (!lastDrill) {
      newStreak = 1;
    } else if (lastDrill.getTime() === today.getTime()) {
      return; // Already drilled today
    } else {
      const yesterday = new Date(today);
      yesterday.setDate(yesterday.getDate() - 1);
      newStreak = lastDrill.getTime() === yesterday.getTime()
        ? (stats.currentStreak as number) + 1
        : 1;
    }

    const longestStreak = Math.max(newStreak, (stats.longestStreak as number) ?? 0);

    await this.db.collection('drill_user_stats').updateOne(
      { userId },
      { $set: { currentStreak: newStreak, longestStreak, lastDrillDate: new Date() } },
    );
  }

  async checkBadges(userId: string) {
    const stats = await this.db.collection('drill_user_stats').findOne({ userId });
    if (!stats) return [];

    const existingBadgeIds = ((stats.badges as { id: string }[]) ?? []).map((b) => b.id);
    const currentStats: Stats = {
      totalDrillsCompleted: (stats.totalDrillsCompleted as number) ?? 0,
      currentStreak: (stats.currentStreak as number) ?? 0,
      level: (stats.level as number) ?? 0,
      correctStreak: 0, // TODO: track in future iteration
    };

    const newBadges: { id: string; name: string; description: string; icon: string; earnedAt: Date }[] = [];

    for (const badge of BADGE_DEFINITIONS) {
      if (existingBadgeIds.includes(badge.id)) continue;
      if (badge.condition(currentStats)) {
        newBadges.push({
          id: badge.id,
          name: badge.name,
          description: badge.description,
          icon: badge.icon,
          earnedAt: new Date(),
        });
      }
    }

    if (newBadges.length > 0) {
      await this.db.collection('drill_user_stats').updateOne(
        { userId },
        { $push: { badges: { $each: newBadges } } } as any,
      );
    }

    return newBadges;
  }

  async getStats(userId: string) {
    return this.db.collection('drill_user_stats').findOne({ userId });
  }

  async getLeaderboard(limit: number, skip: number) {
    return this.db
      .collection('drill_user_stats')
      .find({})
      .sort({ xp: -1 })
      .skip(skip)
      .limit(limit)
      .project({ userId: 1, xp: 1, level: 1, currentStreak: 1, _id: 0 })
      .toArray();
  }
}
