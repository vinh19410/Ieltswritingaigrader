import type {
  BandHistoryItem,
  CriteriaProgressItem,
  CriterionErrorBreakdownItem,
  ErrorBreakdownItem,
  TrackingCriterion,
} from '@writebuddy/contracts';
import {
  CANONICAL_CRITERIA,
  computeHalfErrorReduction,
  computeRecentTrend,
  parseSubmissionErrorSummary,
  zeroCriterionBreakdown,
  type SubmissionErrorSummary,
} from './tracking-error-parser';

const BAND_HISTORY_LIMIT = 100;
const CRITERIA_PROGRESS_LIMIT = 5;
const RECENT_TREND_WINDOW = 6;

export interface StreamedGradingRow {
  id: string;
  overallBand: number;
  trBand: number;
  ccBand: number;
  lrBand: number;
  grBand: number;
  errorSummaryJson: string;
  gradedAt: string;
}

export interface ComputedTrackingStatsRow {
  userId: string;
  overallBand: number;
  firstBand: number;
  bandImprovement: number;
  statsJson: string;
  lastUpdatedAt: string;
}

interface CriteriaWindowPoint {
  date: string;
  trBand: number;
  ccBand: number;
  lrBand: number;
  grBand: number;
}

function pushBounded<T>(buffer: T[], item: T, limit: number): void {
  if (buffer.length >= limit) buffer.shift();
  buffer.push(item);
}

export class TrackingStatsAccumulator {
  private totalSubmissions = 0;
  private firstBand = 0;
  private overallBand = 0;
  private totalErrors = 0;

  private readonly bandHistory: BandHistoryItem[] = [];
  private readonly last5Criteria: CriteriaWindowPoint[] = [];
  private readonly recent6Errors: SubmissionErrorSummary[] = [];
  private readonly perSubmissionErrorCounts: number[] = [];

  private readonly categoryTotals = new Map<string, number>();
  private readonly criterionTotals = new Map<TrackingCriterion, number>(
    CANONICAL_CRITERIA.map((c) => [c, 0]),
  );
  private readonly criterionCategoryTotals = new Map<TrackingCriterion, Map<string, number>>(
    CANONICAL_CRITERIA.map((c) => [c, new Map()]),
  );

  ingest(row: StreamedGradingRow): void {
    if (this.totalSubmissions === 0) this.firstBand = row.overallBand;
    this.overallBand = row.overallBand;
    this.totalSubmissions += 1;

    pushBounded(this.bandHistory, { date: row.gradedAt, band: row.overallBand }, BAND_HISTORY_LIMIT);
    pushBounded(
      this.last5Criteria,
      { date: row.gradedAt, trBand: row.trBand, ccBand: row.ccBand, lrBand: row.lrBand, grBand: row.grBand },
      CRITERIA_PROGRESS_LIMIT,
    );

    const errSummary = parseSubmissionErrorSummary(row.errorSummaryJson);
    this.totalErrors += errSummary.totalErrors;
    this.perSubmissionErrorCounts.push(errSummary.totalErrors);
    pushBounded(this.recent6Errors, errSummary, RECENT_TREND_WINDOW);

    for (const [cat, cnt] of errSummary.categoryCounts) {
      this.categoryTotals.set(cat, (this.categoryTotals.get(cat) ?? 0) + cnt);
    }
    for (const criterion of CANONICAL_CRITERIA) {
      this.criterionTotals.set(
        criterion,
        (this.criterionTotals.get(criterion) ?? 0) + errSummary.criterionCounts[criterion],
      );
      const targetMap = this.criterionCategoryTotals.get(criterion)!;
      for (const [cat, cnt] of errSummary.criterionCategoryCounts[criterion]) {
        targetMap.set(cat, (targetMap.get(cat) ?? 0) + cnt);
      }
    }
  }

  finalize(userId: string, lastUpdatedAt: string): ComputedTrackingStatsRow {
    if (this.totalSubmissions === 0) {
      return {
        userId,
        overallBand: 0,
        firstBand: 0,
        bandImprovement: 0,
        statsJson: JSON.stringify({
          overallBand: null,
          firstBand: null,
          bandImprovement: 0,
          totalSubmissions: 0,
          totalErrors: 0,
          errorReduction: 0,
          errorBreakdown: [],
          criterionErrorBreakdown: zeroCriterionBreakdown(),
          bandHistory: [],
          criteriaProgress: [],
        }),
        lastUpdatedAt,
      };
    }

    const bandImprovement = this.overallBand - this.firstBand;
    const errorReduction = computeHalfErrorReduction(this.perSubmissionErrorCounts);
    const errorBreakdown: ErrorBreakdownItem[] = Array.from(this.categoryTotals.entries())
      .map(([category, count]) => ({
        category,
        count,
        percentage: this.totalErrors > 0 ? Math.round((count / this.totalErrors) * 100) : 0,
        trend: computeRecentTrend(this.recent6Errors, (s) => s.categoryCounts.get(category) ?? 0),
      }))
      .sort((a, b) => b.count - a.count);

    const totalCanonical = CANONICAL_CRITERIA.reduce((sum, c) => sum + (this.criterionTotals.get(c) ?? 0), 0);
    const criterionErrorBreakdown: CriterionErrorBreakdownItem[] = CANONICAL_CRITERIA.map((criterion) => {
      const count = this.criterionTotals.get(criterion) ?? 0;
      const topCategories = Array.from(this.criterionCategoryTotals.get(criterion)!.entries())
        .map(([category, cnt]) => ({ category, count: cnt }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 3);
      return {
        criterion,
        count,
        percentage: totalCanonical > 0 ? Math.round((count / totalCanonical) * 100) : 0,
        trend: computeRecentTrend(this.recent6Errors, (s) => s.criterionCounts[criterion]),
        topCategories,
      };
    });

    const criteriaProgress: CriteriaProgressItem[] = [
      { name: 'Task Response', submissions: this.last5Criteria.map((p) => ({ date: p.date, band: p.trBand })) },
      { name: 'Coherence & Cohesion', submissions: this.last5Criteria.map((p) => ({ date: p.date, band: p.ccBand })) },
      { name: 'Lexical Resource', submissions: this.last5Criteria.map((p) => ({ date: p.date, band: p.lrBand })) },
      { name: 'Grammatical Range', submissions: this.last5Criteria.map((p) => ({ date: p.date, band: p.grBand })) },
    ];

    return {
      userId,
      overallBand: this.overallBand,
      firstBand: this.firstBand,
      bandImprovement,
      statsJson: JSON.stringify({
        overallBand: this.overallBand,
        firstBand: this.firstBand,
        bandImprovement,
        totalSubmissions: this.totalSubmissions,
        totalErrors: this.totalErrors,
        errorReduction,
        errorBreakdown,
        criterionErrorBreakdown,
        bandHistory: this.bandHistory,
        criteriaProgress,
      }),
      lastUpdatedAt,
    };
  }
}
