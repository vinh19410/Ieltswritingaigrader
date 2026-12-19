import {
  improvedEssayCollocationsCacheSchema,
  prepareImprovedEssayCollocationsForRewrite,
  splitImprovedEssayParagraphs,
  type GradingRewriteResponse,
} from '@writebuddy/contracts';
import {
  calculateUpgradedOverallBand,
  clampUpgradedBandsToFloor,
  extractOriginalBandsFromGrading,
  hasHalfBandCriteria,
  isPositiveRewriteWordCount,
  isUpgradedBands,
} from './grading-rewrite-score-metadata.js';

export type RewriteCacheDecision = {
  response?: GradingRewriteResponse;
  legacyFallback: GradingRewriteResponse | null;
  updates: Record<string, unknown>;
  warnings: string[];
};

export function resolveGradingRewriteCache(grading: Record<string, unknown>): RewriteCacheDecision {
  const warnings: string[] = [];
  const fullEssayRewrite = grading.fullEssayRewrite;
  const cachedParagraphs = typeof fullEssayRewrite === 'string'
    ? splitImprovedEssayParagraphs(fullEssayRewrite)
    : null;
  const parsedCachedCollocations = fullEssayRewrite && cachedParagraphs
    ? improvedEssayCollocationsCacheSchema.safeParse(grading.improvedEssayCollocations)
    : null;

  if (typeof fullEssayRewrite === 'string' && cachedParagraphs && parsedCachedCollocations?.success) {
    const preparedCache = prepareImprovedEssayCollocationsForRewrite(
      fullEssayRewrite,
      parsedCachedCollocations.data,
    );
    const upgradedBands = isUpgradedBands(grading.upgradedBands) ? grading.upgradedBands : null;
    const wordCount = isPositiveRewriteWordCount(grading.wordCount) ? grading.wordCount : null;

    if (preparedCache.collocations.length === 10 && preparedCache.missingPhrases.length === 0) {
      if (!upgradedBands || !wordCount) {
        warnings.push('Regenerating cached rewrite because score metadata is incomplete');
        return {
          legacyFallback: {
            fullEssayRewrite,
            topicCollocations: preparedCache.collocations,
          },
          updates: {},
          warnings,
        };
      }

      const originalBands = extractOriginalBandsFromGrading(grading);
      const preserveLegacyScores = hasHalfBandCriteria(upgradedBands);
      const clampedBands = originalBands && !preserveLegacyScores
        ? clampUpgradedBandsToFloor(upgradedBands, originalBands)
        : upgradedBands;
      const upgradedOverallBand = calculateUpgradedOverallBand(clampedBands);
      const updates: Record<string, unknown> = {};

      if (preparedCache.changed) updates.improvedEssayCollocations = preparedCache.collocations;
      if (!preserveLegacyScores && bandsChanged(clampedBands, upgradedBands)) {
        updates.upgradedBands = clampedBands;
      }
      if (!preserveLegacyScores && upgradedOverallBand !== grading.upgradedOverallBand) {
        updates.upgradedOverallBand = upgradedOverallBand;
      }

      return {
        response: {
          fullEssayRewrite,
          topicCollocations: preparedCache.collocations,
          upgradedBands: clampedBands,
          upgradedOverallBand,
          wordCount,
        },
        legacyFallback: null,
        updates,
        warnings,
      };
    }

    warnings.push(
      `Ignoring invalid cached rewrite collocations: missingCount=${preparedCache.missingPhrases.length}, count=${preparedCache.collocations.length}`,
    );
  } else if (fullEssayRewrite && cachedParagraphs && parsedCachedCollocations && !parsedCachedCollocations.success) {
    warnings.push('Ignoring malformed cached rewrite collocations');
  } else if (fullEssayRewrite && !cachedParagraphs) {
    warnings.push('Ignoring structurally invalid cached rewrite');
  }

  return { legacyFallback: null, updates: {}, warnings };
}

function bandsChanged(
  left: NonNullable<GradingRewriteResponse['upgradedBands']>,
  right: NonNullable<GradingRewriteResponse['upgradedBands']>,
): boolean {
  return (
    left.taskResponse !== right.taskResponse ||
    left.coherenceCohesion !== right.coherenceCohesion ||
    left.lexicalResource !== right.lexicalResource ||
    left.grammaticalRange !== right.grammaticalRange
  );
}
