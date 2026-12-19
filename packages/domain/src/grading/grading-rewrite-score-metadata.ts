import type { GradingRewriteResponse } from '@writebuddy/contracts';
import { calculateOverallBand } from './grading-band-scores.js';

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
  return calculateOverallBand(upgradedBands);
}

/**
 * Raise each fresh integer upgraded criterion to at least the original band.
 * Legacy half-band floors are ceiled only for this comparison.
 */
export function clampUpgradedBandsToFloor(upgraded: UpgradedBands, floor: UpgradedBands): UpgradedBands {
  return {
    taskResponse: Math.max(upgraded.taskResponse, Math.ceil(floor.taskResponse)),
    coherenceCohesion: Math.max(upgraded.coherenceCohesion, Math.ceil(floor.coherenceCohesion)),
    lexicalResource: Math.max(upgraded.lexicalResource, Math.ceil(floor.lexicalResource)),
    grammaticalRange: Math.max(upgraded.grammaticalRange, Math.ceil(floor.grammaticalRange)),
  };
}

export function hasHalfBandCriteria(bands: UpgradedBands): boolean {
  return (
    !Number.isInteger(bands.taskResponse) ||
    !Number.isInteger(bands.coherenceCohesion) ||
    !Number.isInteger(bands.lexicalResource) ||
    !Number.isInteger(bands.grammaticalRange)
  );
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
