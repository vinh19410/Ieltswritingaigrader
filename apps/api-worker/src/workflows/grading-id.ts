import type {
  EssaySubmission,
  GrammarError,
  NoResponseGradingResult,
} from '@writebuddy/contracts';

/**
 * Generates a 24-character lowercase hex ID (12 random bytes) compatible with
 * `waitEventSchema.submissionId` (`/^[a-f0-9]{24}$/u`) and web `OBJECT_ID_RE`.
 */
export function randomHex24(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i]!.toString(16).padStart(2, '0');
  }
  return out;
}

export function countEssayWords(content: string): number {
  const trimmed = content.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

/**
 * Builds the compact `grading_results.error_summary_json` (~200-300 B) consumed by
 * `TrackingStatsAccumulator` without ever loading full `result_json`.
 */
export function buildErrorSummaryJson(errors: GrammarError[]): string {
  const categories: Record<string, number> = {};
  const criteria: Record<string, Record<string, number>> = {
    taskResponse: {},
    coherenceCohesion: {},
    lexicalResource: {},
    grammaticalRange: {},
  };

  for (const item of errors) {
    const category = item.category.trim();
    const count = Math.max(item.count, item.examples.length);
    if (category && count > 0) {
      categories[category] = (categories[category] ?? 0) + count;
    }
    for (const ex of item.examples) {
      const target = criteria[ex.criterion];
      if (!target) continue;
      const catKey = category || 'Other';
      target[catKey] = (target[catKey] ?? 0) + 1;
    }
  }

  return JSON.stringify({ categories, criteria });
}

export function createNoResponseGradingResult(essay: EssaySubmission): NoResponseGradingResult {
  const emptyCriterion = () => ({
    band: 0 as const,
    description: 'Không có bài làm.',
    strengths: [],
    weaknesses: [],
    suggestions: [],
  });

  return {
    status: 'no_response',
    overallBand: 0,
    taskResponse: emptyCriterion(),
    coherenceCohesion: emptyCriterion(),
    lexicalResource: emptyCriterion(),
    grammaticalRange: emptyCriterion(),
    essay,
    errors: [],
    wordCount: 0,
  };
}
