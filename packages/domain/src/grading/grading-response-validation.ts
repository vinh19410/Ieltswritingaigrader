import {
  generatedGradingResponseSchema,
  TASK2_TR_ERROR_TYPES,
  validateGeneratedGradingResponse,
  type GeneratedGradingResponse,
} from '@writebuddy/contracts';
import { applyErrorCriterionDerivation } from './grading-error-normalization.js';
import { sanitizeGeneratedGradingResponse } from './grading-output-script-sanitizer.js';
import { sanitizeStrengthsSummary } from './word-count-warning.js';

/** Top-N cap for the Task 2 sentence-correction table so learners are not overwhelmed. */
const SENTENCE_CORRECTIONS_MAX = 8;

/**
 * Case/whitespace-normalized containment: a quote counts as verbatim when its
 * normalized text appears in the normalized essay. Ellipsis truncation markers
 * are stripped before the check so a "…"-suffixed quote still matches its span.
 */
function isVerbatimEssayQuote(quote: string, essay: string): boolean {
  const normalize = (text: string): string =>
    text
      .replace(/…|\.{3}/gu, ' ')
      .replace(/\s+/gu, ' ')
      .trim()
      .toLowerCase();
  const normalizedQuote = normalize(quote);
  if (normalizedQuote.length < 3) {
    // A one/two-character "quote" anchors nothing — treat it as paraphrased.
    return false;
  }
  return normalize(essay).includes(normalizedQuote);
}

/**
 * Drop a paraphrased essayQuote from each logicAnalysis entry. The UI renders
 * essayQuote as the learner's own words ("Câu trong bài"), so a model-invented
 * quote would poison trust in the whole report; dropping it degrades to the
 * chain-only card the way `alignGrammarErrorsToEssay` drops unmatched spans.
 */
function alignLogicAnalysisQuotesToEssay(
  logicAnalysis: unknown,
  essay: string,
): void {
  if (!Array.isArray(logicAnalysis)) {
    return;
  }
  for (const entry of logicAnalysis) {
    if (!entry || typeof entry !== 'object') {
      continue;
    }
    const record = entry as Record<string, unknown>;
    if (typeof record.essayQuote === 'string' && !isVerbatimEssayQuote(record.essayQuote, essay)) {
      delete record.essayQuote;
    }
  }
}

/**
 * A model reply that arrived successfully over the wire but is unusable: truncated,
 * not JSON, off-schema, or missing the rewrite/guidance a high-severity Task 1 error
 * must carry. The transport succeeded, so the SDK will not retry it; the caller
 * decides whether to spend another attempt.
 *
 * `usageError` is the short reason recorded on the AI usage log; `logDetail` carries
 * the diagnostic context that should never reach the client.
 */
export class GradingResponseRejection extends Error {
  constructor(
    readonly usageError: string,
    readonly logDetail: string,
  ) {
    super(usageError);
    this.name = 'GradingResponseRejection';
  }
}

export type GradingResponseAttempt = {
  aiText: string;
  finishReason: string | null;
  completionTokens: number;
  task: string;
  isFinalAttempt: boolean;
  learnerInput: { essay: string; question: string };
};

/** Result of one successfully parsed attempt, plus which fields the sanitizer touched. */
export type ParsedGradingResponse = {
  data: GeneratedGradingResponse;
  foreignFieldPaths: string[];
  /**
   * Present when the final attempt degraded instead of rejecting: Task 2
   * taskResponse error examples that failed structured enforcement were
   * stripped so the learner still receives a grade. `usageError` is the short
   * reason the caller records on the AI usage log.
   */
  taskResponseDegrade?: { usageError: string; droppedCount: number };
};

const TASK2_TR_ERROR_TYPE_SET = new Set(TASK2_TR_ERROR_TYPES);

function normalizeForRewriteComparison(text: string): string {
  return text
    .normalize('NFKC')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

/**
 * Final-attempt Task 2 salvage: drop taskResponse examples that would fail the
 * structured TR enforcement (missing/unknown errorType, missing severity, or a
 * critical/major example without a genuine rewrite), keeping the conforming
 * ones. Categories emptied by the strip are removed entirely. Mirrors the
 * script-sanitizer degrade precedent: a retry cannot help a model that keeps
 * emitting the same shape, so the grade ships without the broken examples
 * instead of failing the submission. Exported for the eval shadow-enforcement
 * check, which must mirror this exact production path.
 */
export function stripNonConformingTask2TaskResponseErrors(
  response: GeneratedGradingResponse,
): { response: GeneratedGradingResponse; droppedCount: number; reasons: string[] } {
  const reasons = new Set<string>();
  let droppedCount = 0;

  const errors = response.errors
    .map((errorCategory) => {
      const examples = errorCategory.examples.filter((example) => {
        if (example.criterion !== 'taskResponse') return true;
        const errorType =
          typeof example.errorType === 'string' ? example.errorType.trim() : '';
        if (!errorType) {
          reasons.add('missing errorType');
          droppedCount += 1;
          return false;
        }
        if (!TASK2_TR_ERROR_TYPE_SET.has(errorType)) {
          reasons.add('unknown errorType');
          droppedCount += 1;
          return false;
        }
        if (example.severity === undefined) {
          reasons.add('missing severity');
          droppedCount += 1;
          return false;
        }
        if (example.severity === 'critical' || example.severity === 'major') {
          const rewritten =
            normalizeForRewriteComparison(example.text) !==
            normalizeForRewriteComparison(example.correction);
          if (!rewritten || example.explanation.trim() === '') {
            reasons.add('critical/major without rewrite or guidance');
            droppedCount += 1;
            return false;
          }
        }
        return true;
      });

      if (examples.length === 0) return null;
      return { ...errorCategory, count: examples.length, examples };
    })
    .filter((category): category is NonNullable<typeof category> => category !== null);

  return {
    response: { ...response, errors },
    droppedCount,
    reasons: [...reasons].sort(),
  };
}

/**
 * Turn one raw model reply into a validated grading response, or reject it.
 *
 * Optional coaching output is sanitized rather than rejected so a malformed extra
 * does not throw away an otherwise usable grade. Word-count fields are deterministic
 * server values and are stripped before validation so a model cannot supply them.
 */
export function parseValidatedGradingResponse(
  attempt: GradingResponseAttempt,
): ParsedGradingResponse {
  const { aiText, finishReason, completionTokens, task, isFinalAttempt, learnerInput } = attempt;
  const context = `finishReason=${finishReason ?? 'unknown'}, completionTokens=${completionTokens}, responseChars=${aiText.length}`;

  if (!aiText) {
    throw new GradingResponseRejection(
      'OpenAI returned an empty grading response.',
      `OpenAI grading returned empty response: ${context}`,
    );
  }

  if (finishReason && finishReason !== 'stop') {
    throw new GradingResponseRejection(
      `OpenAI ended grading response with finish_reason=${finishReason}.`,
      `OpenAI grading ended before completion: ${context}`,
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(aiText);
  } catch {
    throw new GradingResponseRejection(
      'AI grading response was not valid JSON.',
      `Failed to parse AI grading response as JSON: ${context}`,
    );
  }

  if (parsed && typeof parsed === 'object') {
    const record = parsed as Record<string, unknown>;
    const sanitizedSummary = sanitizeStrengthsSummary(record.strengthsSummary);
    if (sanitizedSummary) {
      record.strengthsSummary = sanitizedSummary;
    } else {
      delete record.strengthsSummary;
    }
    delete record.wordCount;
    delete record.wordCountWarning;

    // logicAnalysis + sentenceCorrections are Task 2-only. Strip them from a Task 1
    // reply so a chatty model does not burn an attempt on schema-valid but out-of-scope
    // blocks. For Task 2, cap the sentence table at the top-N so a model that returns
    // more rows is trimmed here rather than hard-rejected — band-6 learners should not
    // be overwhelmed, and an over-long reply is not worth a retry.
    // paragraphFeedback is Task 1-only on the write path: the Task 2 prompt no longer
    // requests it, but a chatty model may still emit it — strip before persist so new
    // Task 2 grading_results docs stay clean. The field stays optional in the schema,
    // so historical Task 2 docs that already carry it are handled by the UI gate.
    if (task === 'task1') {
      delete record.logicAnalysis;
      delete record.sentenceCorrections;
    } else {
      delete record.paragraphFeedback;
      if (Array.isArray(record.sentenceCorrections)) {
        record.sentenceCorrections = record.sentenceCorrections.slice(0, SENTENCE_CORRECTIONS_MAX);
      }
      alignLogicAnalysisQuotesToEssay(record.logicAnalysis, learnerInput.essay);
    }
  }

  const validated = generatedGradingResponseSchema.safeParse(parsed);
  if (!validated.success) {
    const issues = validated.error.issues
      .slice(0, 5)
      .map((issue) => `${issue.path.join('.') || '<root>'}: ${issue.message}`)
      .join('; ');
    throw new GradingResponseRejection(
      `AI grading response schema invalid: ${issues}`,
      `AI grading response validation failed: ${issues}; ${context}`,
    );
  }

  // Per-task taxonomy fill before enforcement so a model that sends a known
  // errorType without severity still hits the critical/major rewrite rules.
  // Task 1 fills from the 23-code taxonomy; Task 2 fills only TR codes and
  // leaves the free-text criteria untouched.
  const isTask1 = task === 'task1';
  let responseForEnforcement: GeneratedGradingResponse = {
    ...validated.data,
    errors: applyErrorCriterionDerivation(validated.data.errors, isTask1 ? 'task1' : 'task2'),
  };

  // Final-attempt degrade for Task 2: a retry cannot fix a model that keeps
  // emitting the same non-conforming shape, so strip the offending
  // taskResponse examples and ship the grade instead of failing the
  // submission after every attempt was spent.
  let taskResponseDegrade: ParsedGradingResponse['taskResponseDegrade'];
  if (!isTask1 && isFinalAttempt) {
    const stripped = stripNonConformingTask2TaskResponseErrors(responseForEnforcement);
    if (stripped.droppedCount > 0) {
      responseForEnforcement = stripped.response;
      taskResponseDegrade = {
        usageError: `task2 taskResponse error dropped on final attempt: ${stripped.reasons.join(', ')}`,
        droppedCount: stripped.droppedCount,
      };
    }
  }

  try {
    validateGeneratedGradingResponse(responseForEnforcement, isTask1 ? 'task1' : 'task2');
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    throw new GradingResponseRejection(
      `AI grading response rejected: ${reason}`,
      `AI grading response failed ${isTask1 ? 'Task 1' : 'Task 2'} error enforcement: ${reason}; ${context}`,
    );
  }

  const scriptResult = sanitizeGeneratedGradingResponse(responseForEnforcement, learnerInput);
  if (scriptResult.foreignFieldPaths.length > 0) {
    if (!isFinalAttempt) {
      throw new GradingResponseRejection(
        'AI grading response contained non-Latin script text.',
        `Non-Latin script in fields: ${scriptResult.foreignFieldPaths.join(', ')}; ${context}`,
      );
    }

    // Final attempt: guard strip-to-empty on required `.min(1)` fields — if the
    // sanitized copy no longer satisfies the schema, reject anyway rather than
    // silently persist a blank field (runtime read paths do not re-validate).
    const reValidated = generatedGradingResponseSchema.safeParse(scriptResult.sanitized);
    if (!reValidated.success) {
      const issues = reValidated.error.issues
        .slice(0, 3)
        .map((issue) => issue.path.join('.') || '<root>')
        .join(', ');
      throw new GradingResponseRejection(
        'AI grading response left required fields empty after script sanitization.',
        `Post-strip schema failure: ${issues}; ${context}`,
      );
    }
  }

  return {
    data: scriptResult.sanitized,
    foreignFieldPaths: scriptResult.foreignFieldPaths,
    ...(taskResponseDegrade ? { taskResponseDegrade } : {}),
  };
}
