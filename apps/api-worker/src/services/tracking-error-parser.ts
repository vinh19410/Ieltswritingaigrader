import type { CriterionErrorBreakdownItem, TrackingCriterion } from '@writebuddy/contracts';

export const CANONICAL_CRITERIA: readonly TrackingCriterion[] = [
  'taskResponse',
  'coherenceCohesion',
  'lexicalResource',
  'grammaticalRange',
];

export interface SubmissionErrorSummary {
  totalErrors: number;
  categoryCounts: Map<string, number>;
  criterionCounts: Record<TrackingCriterion, number>;
  criterionCategoryCounts: Record<TrackingCriterion, Map<string, number>>;
}

function isCanonicalCriterion(value: unknown): value is TrackingCriterion {
  return typeof value === 'string' && CANONICAL_CRITERIA.includes(value as TrackingCriterion);
}

export function zeroCriterionBreakdown(): CriterionErrorBreakdownItem[] {
  return CANONICAL_CRITERIA.map((criterion) => ({
    criterion,
    count: 0,
    percentage: 0,
    trend: 'stable',
    topCategories: [],
  }));
}

function emptySubmissionSummary(): SubmissionErrorSummary {
  return {
    totalErrors: 0,
    categoryCounts: new Map(),
    criterionCounts: {
      taskResponse: 0,
      coherenceCohesion: 0,
      lexicalResource: 0,
      grammaticalRange: 0,
    },
    criterionCategoryCounts: {
      taskResponse: new Map(),
      coherenceCohesion: new Map(),
      lexicalResource: new Map(),
      grammaticalRange: new Map(),
    },
  };
}

function accumulateErrorArray(items: unknown[], summary: SubmissionErrorSummary): void {
  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const entry = item as { category?: unknown; count?: unknown; examples?: unknown };
    const category = typeof entry.category === 'string' ? entry.category : '';
    const count = typeof entry.count === 'number' && Number.isFinite(entry.count) ? entry.count : 1;

    if (category.length > 0) {
      summary.categoryCounts.set(category, (summary.categoryCounts.get(category) ?? 0) + count);
      summary.totalErrors += count;
    }

    if (Array.isArray(entry.examples)) {
      for (const ex of entry.examples) {
        if (!ex || typeof ex !== 'object') continue;
        const criterion = (ex as { criterion?: unknown }).criterion;
        if (!isCanonicalCriterion(criterion)) continue;
        summary.criterionCounts[criterion] += 1;
        if (category.length > 0) {
          const catMap = summary.criterionCategoryCounts[criterion];
          catMap.set(category, (catMap.get(category) ?? 0) + 1);
        }
      }
    }
  }
}

function accumulateCompactObject(
  obj: Record<string, unknown>,
  summary: SubmissionErrorSummary,
): void {
  if (obj.categories && typeof obj.categories === 'object' && !Array.isArray(obj.categories)) {
    for (const [category, rawCount] of Object.entries(obj.categories as Record<string, unknown>)) {
      if (typeof rawCount === 'number' && Number.isFinite(rawCount) && rawCount > 0) {
        summary.categoryCounts.set(category, (summary.categoryCounts.get(category) ?? 0) + rawCount);
        summary.totalErrors += rawCount;
      }
    }
  }

  if (obj.criteria && typeof obj.criteria === 'object' && !Array.isArray(obj.criteria)) {
    for (const [criterion, rawVal] of Object.entries(obj.criteria as Record<string, unknown>)) {
      if (!isCanonicalCriterion(criterion)) continue;
      if (typeof rawVal === 'number' && Number.isFinite(rawVal) && rawVal > 0) {
        summary.criterionCounts[criterion] += rawVal;
      } else if (rawVal && typeof rawVal === 'object' && !Array.isArray(rawVal)) {
        for (const [cat, rawCnt] of Object.entries(rawVal as Record<string, unknown>)) {
          if (typeof rawCnt === 'number' && Number.isFinite(rawCnt) && rawCnt > 0) {
            summary.criterionCounts[criterion] += rawCnt;
            const catMap = summary.criterionCategoryCounts[criterion];
            catMap.set(cat, (catMap.get(cat) ?? 0) + rawCnt);
          }
        }
      }
    }
  }
}

/**
 * Parses lightweight `grading_results.error_summary_json` (~300 B) into normalized counts.
 * Supports legacy `errors[]` shape, `{ errors: [...] }`, and compact `{ categories, criteria }`.
 */
export function parseSubmissionErrorSummary(rawJson: string | null | undefined): SubmissionErrorSummary {
  const summary = emptySubmissionSummary();
  if (!rawJson || rawJson === '{}' || rawJson === '[]') return summary;

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return summary;
  }

  if (Array.isArray(parsed)) {
    accumulateErrorArray(parsed, summary);
    return summary;
  }

  if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.errors)) {
      accumulateErrorArray(obj.errors, summary);
    } else {
      accumulateCompactObject(obj, summary);
    }
  }

  return summary;
}

export function computeRecentTrend(
  recent6: SubmissionErrorSummary[],
  readCount: (s: SubmissionErrorSummary) => number,
): 'up' | 'down' | 'stable' {
  if (recent6.length < 4) return 'stable';
  const splitIdx = recent6.length - 3;
  let priorSum = 0;
  let lastSum = 0;
  for (let i = 0; i < splitIdx; i++) priorSum += readCount(recent6[i]!);
  for (let i = splitIdx; i < recent6.length; i++) lastSum += readCount(recent6[i]!);
  return lastSum > priorSum ? 'up' : lastSum < priorSum ? 'down' : 'stable';
}

export function computeHalfErrorReduction(counts: number[]): number {
  const n = counts.length;
  if (n < 2) return 0;
  const mid = Math.floor(n / 2);
  let firstSum = 0;
  let secondSum = 0;
  for (let i = 0; i < mid; i++) firstSum += counts[i]!;
  for (let i = mid; i < n; i++) secondSum += counts[i]!;
  const firstAvg = firstSum / mid;
  const secondAvg = secondSum / (n - mid);
  if (firstAvg <= 0) return 0;
  return Math.max(-100, Math.min(100, ((firstAvg - secondAvg) / firstAvg) * 100));
}
