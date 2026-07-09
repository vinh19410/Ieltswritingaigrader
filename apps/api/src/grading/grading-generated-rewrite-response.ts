import {
  gradingRewriteResponseSchema,
  prepareImprovedEssayCollocationsForRewrite,
  type GradingRewriteResponse,
} from '@writebuddy/contracts';
import {
  calculateUpgradedOverallBand,
  clampUpgradedBandsToFloor,
  isPositiveRewriteWordCount,
  type UpgradedBands,
} from './grading-rewrite-score-metadata';

export type GeneratedRewriteResponse = {
  fullEssayRewrite: string;
  topicCollocations: GradingRewriteResponse['topicCollocations'];
  upgradedBands: NonNullable<GradingRewriteResponse['upgradedBands']>;
  upgradedOverallBand: number;
  wordCount: number;
};

export type GeneratedRewriteValidationResult =
  | { ok: true; data: GeneratedRewriteResponse }
  | { ok: false; reason: string };

export function parseGeneratedRewriteResponse(
  aiText: string,
  originalBands?: UpgradedBands | null,
): GeneratedRewriteValidationResult {
  if (!aiText.trim()) {
    return { ok: false, reason: 'Rewrite response was empty' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(aiText);
  } catch {
    return { ok: false, reason: `Rewrite response was not valid JSON: chars=${aiText.length}` };
  }

  const validated = gradingRewriteResponseSchema.safeParse(parsed);
  if (!validated.success) {
    const issues = validated.error.issues
      .slice(0, 3)
      .map((i) => `${i.path.join('.') || '<root>'}: ${i.message}`)
      .join('; ');
    return { ok: false, reason: `Rewrite response schema invalid: ${issues}` };
  }

  const { fullEssayRewrite, upgradedBands, wordCount } = validated.data;
  if (!upgradedBands || !isPositiveRewriteWordCount(wordCount)) {
    return { ok: false, reason: 'Rewrite response missing upgraded band metadata' };
  }

  const preparedCollocations = prepareImprovedEssayCollocationsForRewrite(
    fullEssayRewrite,
    validated.data.topicCollocations,
  );

  if (preparedCollocations.missingPhrases.length > 0) {
    return {
      ok: false,
      reason: `Rewrite response collocations did not match improved essay: ${preparedCollocations.missingPhrases.join(', ')}`,
    };
  }

  // Never let an upgraded band fall below the original; clamp when we know the floor.
  const clampedBands = originalBands
    ? clampUpgradedBandsToFloor(upgradedBands, originalBands)
    : upgradedBands;

  return {
    ok: true,
    data: {
      fullEssayRewrite,
      topicCollocations: preparedCollocations.collocations,
      upgradedBands: clampedBands,
      upgradedOverallBand: calculateUpgradedOverallBand(clampedBands),
      wordCount,
    },
  };
}
