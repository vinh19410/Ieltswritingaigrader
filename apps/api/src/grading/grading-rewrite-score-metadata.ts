import type { GradingRewriteResponse } from '@writebuddy/contracts';

export type UpgradedBands = NonNullable<GradingRewriteResponse['upgradedBands']>;

export function isValidRewriteBand(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= 4 &&
    value <= 9 &&
    Number.isInteger(value * 2)
  );
}

export function isPositiveRewriteWordCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

export function isUpgradedBands(value: unknown): value is UpgradedBands {
  if (!value || typeof value !== 'object') return false;

  const candidate = value as Record<keyof UpgradedBands, unknown>;
  return (
    isValidRewriteBand(candidate.taskResponse) &&
    isValidRewriteBand(candidate.coherenceCohesion) &&
    isValidRewriteBand(candidate.lexicalResource) &&
    isValidRewriteBand(candidate.grammaticalRange)
  );
}

export function calculateUpgradedOverallBand(upgradedBands: UpgradedBands): number {
  const average = (
    upgradedBands.taskResponse +
    upgradedBands.coherenceCohesion +
    upgradedBands.lexicalResource +
    upgradedBands.grammaticalRange
  ) / 4;

  return Math.round(average * 2) / 2;
}

/**
 * Raise each upgraded criterion to at least the original band so an improved
 * essay never scores below the original. Pure per-criterion `Math.max`.
 */
export function clampUpgradedBandsToFloor(upgraded: UpgradedBands, floor: UpgradedBands): UpgradedBands {
  return {
    taskResponse: Math.max(upgraded.taskResponse, floor.taskResponse),
    coherenceCohesion: Math.max(upgraded.coherenceCohesion, floor.coherenceCohesion),
    lexicalResource: Math.max(upgraded.lexicalResource, floor.lexicalResource),
    grammaticalRange: Math.max(upgraded.grammaticalRange, floor.grammaticalRange),
  };
}

/**
 * Read the original per-criterion bands off a grading document. Returns null
 * when any criterion band is missing/invalid (legacy docs) so callers can skip
 * clamping instead of throwing.
 */
export function extractOriginalBandsFromGrading(grading: unknown): UpgradedBands | null {
  if (!grading || typeof grading !== 'object') return null;

  const doc = grading as Record<string, { band?: unknown } | undefined>;
  const taskResponse = doc.taskResponse?.band;
  const coherenceCohesion = doc.coherenceCohesion?.band;
  const lexicalResource = doc.lexicalResource?.band;
  const grammaticalRange = doc.grammaticalRange?.band;

  if (
    !isValidRewriteBand(taskResponse) ||
    !isValidRewriteBand(coherenceCohesion) ||
    !isValidRewriteBand(lexicalResource) ||
    !isValidRewriteBand(grammaticalRange)
  ) {
    return null;
  }

  return { taskResponse, coherenceCohesion, lexicalResource, grammaticalRange };
}
