import {
  prepareImprovedEssayCollocationsForRewrite,
  splitImprovedEssayParagraphs,
  type ImprovedEssayCollocation,
} from '@writebuddy/contracts';
import {
  calculateUpgradedOverallBand,
  clampUpgradedBandsToFloor,
  extractOriginalBandsFromGrading,
  hasHalfBandCriteria,
  isPositiveRewriteWordCount,
  isUpgradedBands,
  isValidRewriteBand,
  type UpgradedBands,
} from '../grading/grading-rewrite-score-metadata';

export type ReplayableRewriteCache = {
  fullEssayRewrite: string;
  improvedEssayCollocations: ImprovedEssayCollocation[];
  upgradedBands?: UpgradedBands;
  upgradedOverallBand?: number;
  wordCount?: number;
};

export function getReplayableRewriteCache(grading: Record<string, unknown> | null): ReplayableRewriteCache | null {
  if (!grading || typeof grading.fullEssayRewrite !== 'string' || !Array.isArray(grading.improvedEssayCollocations)) {
    return null;
  }
  if (!splitImprovedEssayParagraphs(grading.fullEssayRewrite)) return null;

  const parsedCollocations = grading.improvedEssayCollocations.filter(isImprovedEssayCollocation);
  if (parsedCollocations.length !== grading.improvedEssayCollocations.length) return null;

  const prepared = prepareImprovedEssayCollocationsForRewrite(grading.fullEssayRewrite, parsedCollocations);
  if (prepared.collocations.length !== 10 || prepared.missingPhrases.length > 0) return null;

  const metadata = getReplayableRewriteScoreMetadata(grading);

  return {
    fullEssayRewrite: grading.fullEssayRewrite,
    improvedEssayCollocations: prepared.collocations,
    ...(metadata && metadata),
  };
}

function getReplayableRewriteScoreMetadata(grading: Record<string, unknown>): Required<
  Pick<ReplayableRewriteCache, 'upgradedBands' | 'upgradedOverallBand' | 'wordCount'>
> | null {
  if (
    !isUpgradedBands(grading.upgradedBands) ||
    !isPositiveRewriteWordCount(grading.wordCount)
  ) {
    return null;
  }

  // Fresh integer metadata keeps the original-score floor on replay. Legacy
  // half-band metadata must replay unchanged.
  const originalBands = extractOriginalBandsFromGrading(grading);
  const upgradedBands = originalBands && !hasHalfBandCriteria(grading.upgradedBands)
    ? clampUpgradedBandsToFloor(grading.upgradedBands, originalBands)
    : grading.upgradedBands;

  const computedOverall = calculateUpgradedOverallBand(upgradedBands);
  const upgradedOverallBand = isValidRewriteBand(grading.overallBand)
    ? Math.max(computedOverall, grading.overallBand)
    : computedOverall;

  return {
    upgradedBands,
    upgradedOverallBand,
    wordCount: grading.wordCount,
  };
}

function isImprovedEssayCollocation(value: unknown): value is ImprovedEssayCollocation {
  if (!value || typeof value !== 'object') return false;

  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.phrase === 'string' &&
    typeof candidate.phonetic === 'string' &&
    typeof candidate.meaningVi === 'string'
  );
}
