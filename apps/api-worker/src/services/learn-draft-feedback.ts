import {
  LEARN_MAX_ISSUES,
  generatedLearnDraftFeedbackSchema,
  type GeneratedLearnDraftFeedback,
} from '@writebuddy/contracts';

/** One character for one, so that a position in the result is the same position in the original. */
function flatten(text: string): string {
  return text
    .replace(/[‘’ʼ`]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/\s/g, ' ')
    .toLowerCase();
}

/** Finds the quote in the learner's own words, allowing for other quote marks, dashes, spaces and case. */
export function findOwnWords(text: string, quote: string): string | null {
  const wanted = flatten(quote).trim();
  if (!wanted) return null;
  const pattern = wanted.split(/ +/).map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join(' +');
  const found = new RegExp(pattern).exec(flatten(text));
  return found ? text.slice(found.index, found.index + found[0].length) : null;
}

/**
 * Reads the AI's answer and keeps the marks the learner can find in their own text.
 * Throws when it gave marks and none can be found: that is a failed grading, not a clean draft,
 * and a clean draft would open the next lesson.
 */
export function readLearnDraftFeedback(answer: string, texts: readonly string[]): GeneratedLearnDraftFeedback {
  const feedback = generatedLearnDraftFeedbackSchema.parse(JSON.parse(answer));
  const issues = feedback.issues.flatMap((issue) => {
    for (const text of texts) {
      const quote = findOwnWords(text, issue.quote);
      if (quote) return [{ ...issue, quote }];
    }
    return [];
  });
  if (feedback.issues.length > 0 && issues.length === 0) throw new Error('No mark quotes the learner’s text');
  return { ...feedback, issues: issues.slice(0, LEARN_MAX_ISSUES) };
}
