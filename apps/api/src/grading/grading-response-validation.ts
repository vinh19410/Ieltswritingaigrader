import {
  generatedGradingResponseSchema,
  validateGeneratedGradingResponse,
  type GeneratedGradingResponse,
} from '@writebuddy/contracts';
import { applyTask1ErrorCriterionDerivation } from './grading-error-normalization';
import { sanitizeGeneratedGradingResponse } from './grading-output-script-sanitizer';
import { sanitizeStrengthsSummary } from './word-count-warning';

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
};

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

  // Task 1: fill criterion + missing severity from taxonomy before enforcement so a
  // model that sends errorType=SVA without severity still hits critical rewrite rules.
  const responseForEnforcement: GeneratedGradingResponse =
    task === 'task1'
      ? {
          ...validated.data,
          errors: applyTask1ErrorCriterionDerivation(validated.data.errors),
        }
      : validated.data;

  try {
    validateGeneratedGradingResponse(
      responseForEnforcement,
      task === 'task1' ? 'task1' : 'task2',
    );
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    throw new GradingResponseRejection(
      `AI grading response rejected: ${reason}`,
      `AI grading response failed Task 1 error enforcement: ${reason}; ${context}`,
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

  return { data: scriptResult.sanitized, foreignFieldPaths: scriptResult.foreignFieldPaths };
}
