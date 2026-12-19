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
} from './grading-rewrite-score-metadata.js';
import { validateWritingStructure, type WritingParagraph } from '../ielts-writing-framework/ielts-writing-structure-validator.js';

export type GeneratedRewriteResponse = {
  fullEssayRewrite: string;
  topicCollocations: GradingRewriteResponse['topicCollocations'];
  upgradedBands: NonNullable<GradingRewriteResponse['upgradedBands']>;
  upgradedOverallBand: number;
  wordCount: number;
};

/** Stable, non-prose failure classification persisted on ai_usage_logs for monitoring. */
export type RewriteValidationFailureCode =
  | 'empty_response'
  | 'invalid_json'
  | 'schema_invalid'
  | 'role_mismatch'
  | 'visible_heading'
  | 'invalid_paragraph_content'
  | 'framework_structure'
  | 'collocation_mismatch';

export type GeneratedRewriteValidationResult =
  | { ok: true; data: GeneratedRewriteResponse }
  | { ok: false; code: RewriteValidationFailureCode; reason: string };

export function parseGeneratedRewriteResponse(
  aiText: string,
  task: EssaySubmission['task'],
  originalBands?: UpgradedBands | null,
  options: { enforceFramework?: boolean } = {},
): GeneratedRewriteValidationResult {
  if (!aiText.trim()) {
    return { ok: false, code: 'empty_response', reason: 'Rewrite response was empty' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(aiText);
  } catch {
    return { ok: false, code: 'invalid_json', reason: `Rewrite response was not valid JSON: chars=${aiText.length}` };
  }

  const validated = generatedGradingRewriteResponseSchema.safeParse(parsed);
  if (!validated.success) {
    const issues = validated.error.issues
      .slice(0, 3)
      .map((i) => `${i.path.join('.') || '<root>'}: ${i.message}`)
      .join('; ');
    return { ok: false, code: 'schema_invalid', reason: `Rewrite response schema invalid: ${issues}` };
  }

  const expectedRoles = task === 'task1'
    ? ['introduction', 'overview', 'body1', 'body2']
    : ['introduction', 'body1', 'body2', 'conclusion'];
  const actualRoles = validated.data.paragraphs.map(({ role }) => role);
  if (actualRoles.some((role, index) => role !== expectedRoles[index])) {
    return {
      ok: false,
      code: 'role_mismatch',
      reason: `Rewrite response paragraph roles invalid for ${task}: ${actualRoles.join(',')}`,
    };
  }

  const paragraphContents = validated.data.paragraphs.map(({ content }) => content);
  if (paragraphContents.some(hasVisibleParagraphHeading)) {
    return { ok: false, code: 'visible_heading', reason: 'Rewrite response paragraph content included a visible heading' };
  }

  const fullEssayRewrite = joinImprovedEssayParagraphs(paragraphContents);
  if (!fullEssayRewrite) {
    return { ok: false, code: 'invalid_paragraph_content', reason: 'Rewrite response paragraph content was structurally invalid' };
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
        code: 'framework_structure',
        reason: `Rewrite response framework invalid: ${residualIssues.map(({ code }) => code).join(',')}`,
      };
    }
  }

  const preparedCollocations = prepareImprovedEssayCollocationsForRewrite(
    fullEssayRewrite,
    validated.data.topicCollocations,
  );

  // Public contract and rewrite cache require exactly 10 collocations that all appear in
  // the essay. Reject partial matches so we never persist a list that cannot cache-hit.
  if (preparedCollocations.missingPhrases.length > 0) {
    return {
      ok: false,
      code: 'collocation_mismatch',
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
      wordCount: effectiveWordCount,
    },
  };
}

function hasVisibleParagraphHeading(content: string): boolean {
  return /^(?:#{1,6}\s*)?(?:\*\*|__)?(?:introduction|overview|body(?:\s+paragraph)?\s*[12]|conclusion)(?:\*\*|__)?(?:\s*[.:\-–—]|\r?\n)/iu.test(
    content.trim(),
  );
}
