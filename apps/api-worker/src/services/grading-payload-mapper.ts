import { getReplayableRewriteCache } from '@writebuddy/domain/shared';

export interface GradingResultRowLike {
  overallBand: number;
  trBand: number;
  ccBand: number;
  lrBand: number;
  grBand: number;
  resultJson: string;
  gradedAt: string;
}

export interface GradingRewriteRowLike {
  rewriteJson: string;
  scoreMetaJson: string;
}

export function safeParseJsonObject(raw: string | null | undefined): Record<string, unknown> {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return {};
  } catch {
    return {};
  }
}

export function mapGradingPayload(
  gradingRow: GradingResultRowLike | undefined,
  rewriteRow: GradingRewriteRowLike | undefined,
  options: { fallbackWordCount?: number; submissionId?: string } = {},
): Record<string, unknown> | null {
  if (!gradingRow) return null;

  const parsed = safeParseJsonObject(gradingRow.resultJson);
  const parsedRewrite = rewriteRow ? safeParseJsonObject(rewriteRow.rewriteJson) : null;
  const parsedScoreMeta = rewriteRow ? safeParseJsonObject(rewriteRow.scoreMetaJson) : null;

  const rewriteCandidate: Record<string, unknown> = {
    ...parsed,
    overallBand: gradingRow.overallBand,
    taskResponse: parsed.taskResponse ?? { band: gradingRow.trBand },
    coherenceCohesion: parsed.coherenceCohesion ?? { band: gradingRow.ccBand },
    lexicalResource: parsed.lexicalResource ?? { band: gradingRow.lrBand },
    grammaticalRange: parsed.grammaticalRange ?? { band: gradingRow.grBand },
    ...(parsedRewrite ?? {}),
    ...(parsedScoreMeta ?? {}),
  };

  const rewriteCache = getReplayableRewriteCache(rewriteCandidate);

  const result: Record<string, unknown> = {
    overallBand: gradingRow.overallBand,
    taskResponse: parsed.taskResponse,
    coherenceCohesion: parsed.coherenceCohesion,
    lexicalResource: parsed.lexicalResource,
    grammaticalRange: parsed.grammaticalRange,
    errors: parsed.errors ?? [],
  };

  if (typeof parsed.wordCount === 'number') {
    result.wordCount = parsed.wordCount;
  } else if (options.fallbackWordCount !== undefined) {
    result.wordCount = options.fallbackWordCount;
  }

  for (const key of [
    'wordCountWarning',
    'strengthsSummary',
    'paragraphFeedback',
    'logicAnalysis',
    'sentenceCorrections',
    'vocabularyEnhancements',
  ] as const) {
    if (parsed[key]) result[key] = parsed[key];
  }

  if (rewriteCache) {
    result.fullEssayRewrite = rewriteCache.fullEssayRewrite;
    result.improvedEssayCollocations = rewriteCache.improvedEssayCollocations;
    if (rewriteCache.upgradedBands) {
      result.upgradedBands = rewriteCache.upgradedBands;
      result.upgradedOverallBand = rewriteCache.upgradedOverallBand;
      result.wordCount = rewriteCache.wordCount;
    }
  }

  if (options.submissionId !== undefined) {
    result.submissionId = options.submissionId;
  }

  return result;
}
