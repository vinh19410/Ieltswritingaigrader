import {
  errorSeveritySchema,
  type ErrorSeverity,
} from "@writebuddy/contracts";

/** Rank for sort: critical first, missing severity treated as low (end of list). */
export const SEVERITY_ORDER: Record<ErrorSeverity, number> = {
  critical: 0,
  major: 1,
  minor: 2,
  low: 3,
};

export const SEVERITY_BADGE_CLASS: Record<ErrorSeverity, string> = {
  critical:
    "border-transparent bg-red-600 text-white dark:bg-red-700 dark:text-red-50",
  major:
    "border-transparent bg-orange-500 text-white dark:bg-orange-600 dark:text-orange-50",
  minor:
    "border-transparent bg-yellow-400 text-yellow-950 dark:bg-yellow-600 dark:text-yellow-50",
  low: "border-transparent bg-gray-200 text-gray-700 dark:bg-gray-700 dark:text-gray-200",
};

/** Short badge letter per plan: C / M / m / L */
export const SEVERITY_BADGE_LETTER: Record<ErrorSeverity, string> = {
  critical: "C",
  major: "M",
  minor: "m",
  low: "L",
};

export function parseErrorSeverity(value: unknown): ErrorSeverity | undefined {
  const parsed = errorSeveritySchema.safeParse(value);
  return parsed.success ? parsed.data : undefined;
}

export function getSeverityRank(severity: ErrorSeverity | undefined): number {
  if (!severity) return SEVERITY_ORDER.low;
  return SEVERITY_ORDER[severity];
}

/**
 * Sort annotation/list items by severity (critical → major → minor → low).
 * Missing severity is treated as low so legacy results stay at the end.
 * Stable for equal ranks via original index.
 */
export function sortBySeverity<T extends { severity?: ErrorSeverity }>(
  items: readonly T[]
): T[] {
  return items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => {
      const rankDiff =
        getSeverityRank(a.item.severity) - getSeverityRank(b.item.severity);
      return rankDiff !== 0 ? rankDiff : a.index - b.index;
    })
    .map(({ item }) => item);
}

/**
 * Show a badge whenever severity is present on a fresh result.
 * Legacy results without severity stay badge-less (neutral degradation).
 * Includes `low` so OTHER/low tags remain visible to learners.
 */
export function shouldShowSeverityBadge(
  severity: ErrorSeverity | undefined
): severity is ErrorSeverity {
  return (
    severity === "critical" ||
    severity === "major" ||
    severity === "minor" ||
    severity === "low"
  );
}

export function getSeverityBadgeClass(
  severity: ErrorSeverity | undefined
): string | undefined {
  if (!shouldShowSeverityBadge(severity)) return undefined;
  return SEVERITY_BADGE_CLASS[severity];
}

/** Full severity word for UI tags (critical / major / minor / low). */
export function getSeverityBadgeLabel(
  severity: ErrorSeverity | undefined
): string | undefined {
  if (!shouldShowSeverityBadge(severity)) return undefined;
  return severity;
}
