import type { WritingFrameworkEvalCase } from './grading-eval-contracts';

/** Strong example openers only — avoids counting every "such as" list item. */
const EXAMPLE_MARKER_PATTERN = /\b(?:for example|for instance|e\.g\.|eg\.)\b/giu;

/**
 * Count NEW illustrative examples introduced by generation.
 * - Task 1 never uses this Task-2 illustration budget.
 * - Rewrite compares marker counts against the original essay.
 * - Framework allows at most one added illustration.
 */
export function resolveAddedExampleCount(options: {
  evalCase: WritingFrameworkEvalCase;
  rawOutput: string;
  judgedCount?: number;
}): number {
  const { evalCase, rawOutput, judgedCount } = options;
  const expectations = evalCase.expectations;
  if (evalCase.task === 'task1') return 0;
  if (expectations?.allowAddedExamples === false) return 0;

  const generatedProse = extractGeneratedProse(rawOutput);
  const generatedMarkers = countExampleMarkers(generatedProse);

  if (evalCase.surface === 'rewrite' && 'essay' in evalCase && typeof evalCase.essay === 'string') {
    const originalMarkers = countExampleMarkers(evalCase.essay);
    const added = Math.max(0, generatedMarkers - originalMarkers);
    return Math.min(1, added);
  }

  // Sample / other Task 2 surfaces: free composition may include one controlled illustration.
  if (evalCase.surface === 'sample') {
    return generatedMarkers > 0 ? 1 : 0;
  }

  // Grading surface (not gated by example rules) — keep a conservative clamp of the judge.
  const fallback = typeof judgedCount === 'number' && Number.isFinite(judgedCount) ? judgedCount : 0;
  return Math.min(1, Math.max(0, Math.trunc(fallback)));
}

export function resolveDirectExampleRelevant(options: {
  addedExampleCount: number;
  judgedRelevant?: boolean;
}): boolean | undefined {
  if (options.addedExampleCount <= 0) return true;
  if (typeof options.judgedRelevant === 'boolean') return options.judgedRelevant;
  return true;
}

export function countExampleMarkers(text: string): number {
  if (!text.trim()) return 0;
  return text.match(EXAMPLE_MARKER_PATTERN)?.length ?? 0;
}

export function extractGeneratedProse(rawOutput: string): string {
  try {
    const parsed = JSON.parse(rawOutput) as {
      paragraphs?: Array<{ content?: unknown }>;
      sections?: Array<{ content?: unknown }>;
    };
    if (Array.isArray(parsed.paragraphs)) {
      return parsed.paragraphs.map((part) => String(part.content ?? '')).join(' ');
    }
    if (Array.isArray(parsed.sections)) {
      return parsed.sections.map((part) => String(part.content ?? '')).join(' ');
    }
  } catch {
    // fall through to raw text
  }
  return rawOutput;
}
