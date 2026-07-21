import {
  generatedGradingRewriteResponseSchema,
  joinImprovedEssayParagraphs,
  prepareImprovedEssayCollocationsForRewrite,
  type EssaySubmission,
  type GradingRewriteResponse,
} from '@writebuddy/contracts';
import {
  calculateUpgradedOverallBand,
  clampUpgradedBandsToFloor,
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
  task: EssaySubmission['task'],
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

  const validated = generatedGradingRewriteResponseSchema.safeParse(parsed);
  if (!validated.success) {
    const issues = validated.error.issues
      .slice(0, 3)
      .map((i) => `${i.path.join('.') || '<root>'}: ${i.message}`)
      .join('; ');
    return { ok: false, reason: `Rewrite response schema invalid: ${issues}` };
  }

  const expectedRoles = task === 'task1'
    ? ['introduction', 'overview', 'body1', 'body2']
    : ['introduction', 'body1', 'body2', 'conclusion'];
  const actualRoles = validated.data.paragraphs.map(({ role }) => role);
  if (actualRoles.some((role, index) => role !== expectedRoles[index])) {
    return {
      ok: false,
      reason: `Rewrite response paragraph roles invalid for ${task}: ${actualRoles.join(',')}`,
    };
  }

  const paragraphContents = validated.data.paragraphs.map(({ content }) => content);
  if (paragraphContents.some(hasVisibleParagraphHeading)) {
    return { ok: false, reason: 'Rewrite response paragraph content included a visible heading' };
  }

  const fullEssayRewrite = joinImprovedEssayParagraphs(paragraphContents);
  if (!fullEssayRewrite) {
    return { ok: false, reason: 'Rewrite response paragraph content was structurally invalid' };
  }

  const { upgradedBands, wordCount } = validated.data;

  const preparedCollocations = prepareImprovedEssayCollocationsForRewrite(
    fullEssayRewrite,
    validated.data.topicCollocations,
  );

  if (preparedCollocations.missingPhrases.length > 0) {
    return {
      ok: false,
      reason: `Rewrite response collocations did not match improved essay: count=${preparedCollocations.missingPhrases.length}`,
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

function hasVisibleParagraphHeading(content: string): boolean {
  return /^(?:#{1,6}\s*)?(?:\*\*|__)?(?:introduction|overview|body(?:\s+paragraph)?\s*[12]|conclusion)(?:\*\*|__)?(?:\s*[.:\-–—]|\r?\n)/iu.test(
    content.trim(),
  );
}
