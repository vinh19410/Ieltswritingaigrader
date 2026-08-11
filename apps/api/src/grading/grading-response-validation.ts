import {
  generatedGradingResponseSchema,
  validateGeneratedGradingResponse,
  type GeneratedGradingResponse,
} from '@writebuddy/contracts';
import { applyTask1ErrorCriterionDerivation } from './grading-error-normalization';
import { sanitizeStrengthsSummary } from './word-count-warning';

/** Top-N cap for the Task 2 sentence-correction table so learners are not overwhelmed. */
const SENTENCE_CORRECTIONS_MAX = 8;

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
): GeneratedGradingResponse {
  const { aiText, finishReason, completionTokens, task } = attempt;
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

  return responseForEnforcement;
}
