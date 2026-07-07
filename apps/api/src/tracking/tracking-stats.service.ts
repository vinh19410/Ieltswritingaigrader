import { Injectable, Inject, Logger } from '@nestjs/common';
import { Db } from 'mongodb';
import { OnEvent } from '@nestjs/event-emitter';
import { MONGO_DB } from '../database/database.constants';
import { UserSettingsService } from '../user-settings/user-settings.service';
import type { TrackingProgressResponse, TrackingCriterion, CriterionErrorBreakdownItem } from '@writebuddy/contracts';

const CANONICAL_CRITERIA: TrackingCriterion[] = [
  'taskResponse',
  'coherenceCohesion',
  'lexicalResource',
  'grammaticalRange',
];

@Injectable()
export class TrackingStatsService {
  private readonly logger = new Logger(TrackingStatsService.name);
  private recomputeInFlight = new Map<string, Promise<void>>();
  private pendingRecompute = new Set<string>();

  constructor(
    @Inject(MONGO_DB) private readonly db: Db,
    private readonly userSettingsService: UserSettingsService,
  ) {}

  @OnEvent('grading.completed', { async: true })
  async handleGradingCompleted(payload: { userId: string }) {
    if (this.recomputeInFlight.has(payload.userId)) {
      this.pendingRecompute.add(payload.userId);
      return;
    }

    try {
      const promise = this.recomputeUntilIdle(payload.userId);
      this.recomputeInFlight.set(payload.userId, promise);
      await promise;
    } catch (err) {
      this.logger.warn(`Recompute failed for user ${payload.userId}`, err);
    } finally {
      this.recomputeInFlight.delete(payload.userId);
    }
  }

  private async recomputeUntilIdle(userId: string): Promise<void> {
    do {
      this.pendingRecompute.delete(userId);
      await this.recompute(userId);
    } while (this.pendingRecompute.has(userId));
  }

  async recompute(userId: string): Promise<void> {
    const results = await this.db.collection('grading_results').find(
      { userId },
      {
        projection: {
          overallBand: 1,
          gradedAt: 1,
          'errors.category': 1,
          'errors.count': 1,
          'errors.examples.criterion': 1,
          'taskResponse.band': 1,
          'coherenceCohesion.band': 1,
          'lexicalResource.band': 1,
          'grammaticalRange.band': 1,
        },
      },
    ).sort({ gradedAt: 1 }).toArray();

    if (results.length === 0) {
      await this.db.collection('user_progress_stats').updateOne(
        { userId },
        {
          $set: {
            overallBand: null,
            firstBand: null,
            bandImprovement: 0,
            totalSubmissions: 0,
            totalErrors: 0,
            errorReduction: 0,
            errorBreakdown: [],
            criterionErrorBreakdown: this.zeroCriterionBreakdown(),
            bandHistory: [],
            criteriaProgress: [],
            lastUpdatedAt: new Date(),
          },
        },
        { upsert: true },
      );
      return;
    }

    const totalSubmissions = results.length;
    const firstBand = results[0].overallBand;
    const overallBand = results[results.length - 1].overallBand;
    const bandImprovement = overallBand - firstBand;

    const bandHistory = results.slice(-100).map(r => ({
      date: r.gradedAt.toISOString(),
      band: r.overallBand,
    }));

    // Legacy category-level error aggregation (preserved for compatibility)
    const errorCounts = new Map<string, number>();
    let totalErrors = 0;
    for (const r of results) {
      if (r.errors && Array.isArray(r.errors)) {
        for (const e of r.errors) {
          const count = e.count ?? 1;
          errorCounts.set(e.category, (errorCounts.get(e.category) ?? 0) + count);
          totalErrors += count;
        }
      }
    }

    const errorBreakdown = Array.from(errorCounts.entries()).map(([category, count]) => {
      const percentage = totalErrors > 0 ? Math.round((count / totalErrors) * 100) : 0;
      const trend = this.computeCategoryTrend(results, category);
      return { category, count, percentage, trend };
    }).sort((a, b) => b.count - a.count);

    // Criterion-level error aggregation from examples[].criterion
    const criterionErrorBreakdown = this.computeCriterionBreakdown(results);

    // Error reduction
    let errorReduction = 0;
    if (totalSubmissions >= 2) {
      const mid = Math.floor(totalSubmissions / 2);
      const firstHalf = results.slice(0, mid);
      const secondHalf = results.slice(mid);
      const firstHalfAvg = this.avgErrors(firstHalf);
      const secondHalfAvg = this.avgErrors(secondHalf);
      if (firstHalfAvg > 0) {
        errorReduction = Math.max(-100, Math.min(100,
          ((firstHalfAvg - secondHalfAvg) / firstHalfAvg) * 100,
        ));
      }
    }

    // Criteria progress (last 5 submissions)
    const last5 = results.slice(-5);
    const criteriaProgress = [
      { name: 'Task Response', submissions: last5.map(r => ({ date: r.gradedAt.toISOString(), band: r.taskResponse?.band ?? 0 })) },
      { name: 'Coherence & Cohesion', submissions: last5.map(r => ({ date: r.gradedAt.toISOString(), band: r.coherenceCohesion?.band ?? 0 })) },
      { name: 'Lexical Resource', submissions: last5.map(r => ({ date: r.gradedAt.toISOString(), band: r.lexicalResource?.band ?? 0 })) },
      { name: 'Grammatical Range', submissions: last5.map(r => ({ date: r.gradedAt.toISOString(), band: r.grammaticalRange?.band ?? 0 })) },
    ];

    await this.db.collection('user_progress_stats').updateOne(
      { userId },
      {
        $set: {
          overallBand,
          firstBand,
          bandImprovement,
          totalSubmissions,
          totalErrors,
          errorReduction,
          errorBreakdown,
          criterionErrorBreakdown,
          bandHistory,
          criteriaProgress,
          lastUpdatedAt: new Date(),
        },
      },
      { upsert: true },
    );
  }

  async getProgress(userId: string): Promise<TrackingProgressResponse> {
    let doc = await this.db.collection('user_progress_stats').findOne({ userId });

    if (!doc) {
      if (!this.recomputeInFlight.has(userId)) {
        await this.recompute(userId);
      } else {
        await this.recomputeInFlight.get(userId);
      }
      doc = await this.db.collection('user_progress_stats').findOne({ userId });
    }

    const settings = await this.userSettingsService.getSettings(userId);
    const targetBand = settings.targetBand;
    const overallBand = doc?.overallBand ?? null;

    let targetProgress = 0;
    if (targetBand && targetBand > 4 && overallBand !== null) {
      targetProgress = Math.min(((overallBand - 4) / (targetBand - 4)) * 100, 100);
    }

    return {
      overallBand,
      bandImprovement: doc?.bandImprovement ?? 0,
      totalSubmissions: doc?.totalSubmissions ?? 0,
      totalErrors: doc?.totalErrors ?? 0,
      errorReduction: doc?.errorReduction ?? 0,
      targetBand,
      targetProgress,
      errorBreakdown: doc?.errorBreakdown ?? [],
      criterionErrorBreakdown: doc?.criterionErrorBreakdown ?? this.zeroCriterionBreakdown(),
      bandHistory: doc?.bandHistory ?? [],
      criteriaProgress: doc?.criteriaProgress ?? [],
    };
  }

  private zeroCriterionBreakdown(): CriterionErrorBreakdownItem[] {
    return CANONICAL_CRITERIA.map(criterion => ({
      criterion,
      count: 0,
      percentage: 0,
      trend: 'stable' as const,
      topCategories: [],
    }));
  }

  private computeCriterionBreakdown(results: any[]): CriterionErrorBreakdownItem[] {
    // criterion -> total example count
    const criterionCounts = new Map<TrackingCriterion, number>(
      CANONICAL_CRITERIA.map(c => [c, 0]),
    );
    // criterion -> category -> count
    const criterionCategoryCounts = new Map<TrackingCriterion, Map<string, number>>(
      CANONICAL_CRITERIA.map(c => [c, new Map()]),
    );

    for (const r of results) {
      if (!r.errors || !Array.isArray(r.errors)) continue;
      for (const e of r.errors) {
        if (!e.examples || !Array.isArray(e.examples)) continue;
        for (const ex of e.examples) {
          const criterion = ex.criterion as TrackingCriterion;
          if (!CANONICAL_CRITERIA.includes(criterion)) continue;
          criterionCounts.set(criterion, (criterionCounts.get(criterion) ?? 0) + 1);
          const catMap = criterionCategoryCounts.get(criterion)!;
          catMap.set(e.category, (catMap.get(e.category) ?? 0) + 1);
        }
      }
    }

    const totalCanonical = CANONICAL_CRITERIA.reduce((sum, c) => sum + (criterionCounts.get(c) ?? 0), 0);

    return CANONICAL_CRITERIA.map(criterion => {
      const count = criterionCounts.get(criterion) ?? 0;
      const percentage = totalCanonical > 0 ? Math.round((count / totalCanonical) * 100) : 0;
      const trend = this.computeCriterionTrend(results, criterion);
      const catMap = criterionCategoryCounts.get(criterion)!;
      const topCategories = Array.from(catMap.entries())
        .map(([category, cnt]) => ({ category, count: cnt }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 3);
      return { criterion, count, percentage, trend, topCategories };
    });
  }

  private computeCriterionTrend(results: any[], criterion: TrackingCriterion): 'up' | 'down' | 'stable' {
    if (results.length < 4) return 'stable';
    const last3 = results.slice(-3);
    const prior3 = results.slice(-6, -3);
    if (prior3.length === 0) return 'stable';

    const countExamplesInSlice = (slice: any[]) =>
      slice.reduce((sum, r) => {
        if (!r.errors || !Array.isArray(r.errors)) return sum;
        return sum + r.errors.reduce((s: number, e: any) => {
          if (!e.examples || !Array.isArray(e.examples)) return s;
          return s + e.examples.filter((ex: any) => ex.criterion === criterion).length;
        }, 0);
      }, 0);

    const last3Count = countExamplesInSlice(last3);
    const prior3Count = countExamplesInSlice(prior3);

    if (last3Count > prior3Count) return 'up';
    if (last3Count < prior3Count) return 'down';
    return 'stable';
  }

  private computeCategoryTrend(results: any[], category: string): 'up' | 'down' | 'stable' {
    if (results.length < 4) return 'stable';
    const last3 = results.slice(-3);
    const prior3 = results.slice(-6, -3);
    if (prior3.length === 0) return 'stable';

    const countInSlice = (slice: any[]) =>
      slice.reduce((sum, r) => {
        if (!r.errors || !Array.isArray(r.errors)) return sum;
        const found = r.errors.find((e: any) => e.category === category);
        return sum + (found?.count ?? 0);
      }, 0);

    const last3Count = countInSlice(last3);
    const prior3Count = countInSlice(prior3);

    if (last3Count > prior3Count) return 'up';
    if (last3Count < prior3Count) return 'down';
    return 'stable';
  }

  private avgErrors(slice: any[]): number {
    if (slice.length === 0) return 0;
    const total = slice.reduce((sum, r) => {
      if (!r.errors || !Array.isArray(r.errors)) return sum;
      return sum + r.errors.reduce((s: number, e: any) => s + (e.count ?? 1), 0);
    }, 0);
    return total / slice.length;
  }
}
