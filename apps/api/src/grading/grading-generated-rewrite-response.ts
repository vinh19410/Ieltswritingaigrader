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
import { validateWritingStructure, type WritingParagraph } from '../ielts-writing-framework/ielts-writing-structure-validator';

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
  options: { enforceFramework?: boolean } = {},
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

  let effectiveWordCount = wordCount;
  if (options.enforceFramework) {
    const structure = validateWritingStructure({
      task,
      paragraphs: validated.data.paragraphs as WritingParagraph[],
      reportedWordCount: wordCount,
      generationMode: true,
    });
    const residualIssues = structure.issues.filter((issue) => issue.code !== 'reported_word_count_mismatch');
    // Trust counted prose over a misreported wordCount field when structure is otherwise valid.
    if (structure.issues.some((issue) => issue.code === 'reported_word_count_mismatch')) {
      effectiveWordCount = structure.wordCount;
    }
    if (residualIssues.length > 0) {
      return {
        ok: false,
        reason: `Rewrite response framework invalid: ${residualIssues.map(({ code }) => code).join(',')}`,
      };
    }
  }

  const preparedCollocations = prepareImprovedEssayCollocationsForRewrite(
    fullEssayRewrite,
    validated.data.topicCollocations,
  );

  const matchedCollocations = preparedCollocations.collocations.filter(
    (collocation) => !preparedCollocations.missingPhrases.includes(collocation.phrase),
  );
  // Under framework enforcement, keep only phrases that appear in the rewrite. Allow
  // partial lists so structure-valid drafts are not rejected solely for collocation drift.
  if (options.enforceFramework) {
    if (matchedCollocations.length < 5) {
      return {
        ok: false,
        reason: `Rewrite response collocations did not match improved essay: count=${preparedCollocations.missingPhrases.length}`,
      };
    }
  } else if (preparedCollocations.missingPhrases.length > 0) {
    return {
      ok: false,
      reason: `Rewrite response collocations did not match improved essay: count=${preparedCollocations.missingPhrases.length}`,
    };
  }
  const acceptedCollocations = options.enforceFramework
    ? matchedCollocations
    : preparedCollocations.collocations

  // Never let an upgraded band fall below the original; clamp when we know the floor.
  const clampedBands = originalBands
    ? clampUpgradedBandsToFloor(upgradedBands, originalBands)
    : upgradedBands;

  return {
    ok: true,
    data: {
      fullEssayRewrite,
      topicCollocations: acceptedCollocations,
      upgradedBands: clampedBands,
      upgradedOverallBand: calculateUpgradedOverallBand(clampedBands),
      wordCount: effectiveWordCount,
    },
  };
}

function hasVisibleParagraphHeading(content: string): boolean {
  return /^(?:#{1,6}\s*)?(?:\*\*|__)?(?:introduction|overview|body(?:\s+paragraph)?\s*[12]|conclusion)(?:\*\*|__)?(?:\s*[.:\-–—]|\r?\n)/iu.test(
    content.trim(),
  );
}
