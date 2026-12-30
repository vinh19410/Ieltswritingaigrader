import {
  LEARN_MAX_ISSUES,
  generatedLearnDraftFeedbackSchema,
  learnIssueSchema,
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

const DEFAULT_PRAISE = 'Bạn đã viết trọn một bản và nộp để được chấm.';

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

/** Models do answer 3.5 or 6.25 now and then, which is no reason to throw a whole grading away. */
function toBand(value: unknown): unknown {
  return typeof value === 'number' && value >= 0 && value <= 9 ? Math.max(4, Math.round(value * 2) / 2) : value;
}

/**
 * Reads the AI's answer and keeps the well-formed marks the learner can find in their own text.
 * Throws when it gave marks and none can be used: that is a failed grading, not a clean draft,
 * and a clean draft would open the next lesson.
 */
export function readLearnDraftFeedback(answer: string, texts: readonly string[]): GeneratedLearnDraftFeedback {
  const raw: unknown = JSON.parse(answer);
  const { bands, issues: marks, praise } = isObject(raw) ? raw : {};
  if (!Array.isArray(marks)) throw new Error('The AI answer has no list of marks');
  const issues = marks.flatMap((mark: unknown) => {
    const { data: issue } = learnIssueSchema.safeParse(mark);
    if (!issue) return [];
    for (const text of texts) {
      const quote = findOwnWords(text, issue.quote);
      if (quote) return [{ ...issue, quote }];
    }
    return [];
  });
  if (marks.length > 0 && issues.length === 0) throw new Error('No mark quotes the learner’s text');
  return generatedLearnDraftFeedbackSchema.parse({
    bands: isObject(bands) ? Object.fromEntries(Object.entries(bands).map(([key, band]) => [key, toBand(band)])) : bands,
    issues: issues.slice(0, LEARN_MAX_ISSUES),
    // Kind words are no reason to fail a grading either.
    praise: (typeof praise === 'string' && praise.trim().slice(0, 600)) || DEFAULT_PRAISE,
  });
}
