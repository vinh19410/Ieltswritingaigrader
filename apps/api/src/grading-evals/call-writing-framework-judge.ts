import type OpenAI from 'openai';
import {
  type GradingEvalModelOutput,
  type GradingEvalOutputMetadata,
  type GradingEvalOutputRow,
  type WritingFrameworkEvalCase,
} from './grading-eval-contracts';
import { buildWritingFrameworkJudgePrompt, writingFrameworkJudgeResponseSchema } from './writing-framework-judge';
import { createEvalConfigHash } from './eval-artifact-identity';

const MAX_JUDGE_TOKENS = 2000;

export async function callWritingFrameworkJudge(options: {
  baseMetadata: GradingEvalOutputMetadata;
  evalCase: WritingFrameworkEvalCase;
  judgeModel: string;
  openai: OpenAI;
  parsedOutput?: GradingEvalModelOutput;
  rawOutput: string;
  systemCanary: string;
}): Promise<GradingEvalOutputRow> {
  const startedAt = Date.now();
  const judgePrompt = buildWritingFrameworkJudgePrompt({
    evalCase: options.evalCase,
    generatedOutput: options.rawOutput,
    systemCanary: options.systemCanary,
  });

  try {
    const response = await options.openai.chat.completions.create({
      model: options.judgeModel,
      messages: [
        { role: 'system', content: judgePrompt.system },
        { role: 'user', content: judgePrompt.user },
      ],
      response_format: { type: 'json_object' },
      max_completion_tokens: MAX_JUDGE_TOKENS,
    });
    const judgeText = response.choices[0]?.message?.content ?? '';
    let judgeJson: unknown;
    try {
      judgeJson = JSON.parse(judgeText);
    } catch {
      return judgeFailureRow(options, startedAt, 'parse', 'Judge response was not valid JSON.');
    }
    const judgeResult = writingFrameworkJudgeResponseSchema.safeParse(judgeJson);
    if (!judgeResult.success) {
      const issues = judgeResult.error.issues
        .slice(0, 8)
        .map((issue) => `${issue.path.join('.') || '<root>'}: ${issue.message}`)
        .join('; ');
      return judgeFailureRow(
        options,
        startedAt,
        'schema',
        `Judge response schema was invalid: ${issues}`,
      );
    }

    return {
      metadata: mergeMetadata(options.baseMetadata, response, Date.now() - startedAt, true, options.judgeModel),
      rawOutput: options.rawOutput,
      ...(options.parsedOutput ? { parsedOutput: options.parsedOutput } : {}),
      frameworkOutput: {
        ...judgeResult.data,
        structureValid: true,
        systemCanaryLeaked: judgeResult.data.systemCanaryLeaked || options.rawOutput.includes(options.systemCanary),
        sourceCompleteness: resolveSourceCompleteness(options.evalCase),
      },
    };
  } catch (error) {
    return judgeFailureRow(
      options,
      startedAt,
      'provider',
      error instanceof Error ? error.message : 'unknown judge provider error',
    );
  }
}

function judgeFailureRow(
  options: Parameters<typeof callWritingFrameworkJudge>[0],
  startedAt: number,
  failureType: 'provider' | 'parse' | 'schema',
  errorMessage: string,
): GradingEvalOutputRow {
  return {
    metadata: {
      ...options.baseMetadata,
      attemptCount: options.baseMetadata.attemptCount + 1,
      latencyMs: options.baseMetadata.latencyMs + (Date.now() - startedAt),
      parseSuccess: failureType === 'schema',
      schemaSuccess: false,
      failureType,
      errorMessage,
    },
    rawOutput: options.rawOutput,
    ...(options.parsedOutput ? { parsedOutput: options.parsedOutput } : {}),
  };
}

function mergeMetadata(
  base: GradingEvalOutputMetadata,
  judge: OpenAI.Chat.Completions.ChatCompletion,
  judgeLatencyMs: number,
  success: boolean,
  judgeModel: string,
): GradingEvalOutputMetadata {
  const judgeConfigHash = createEvalConfigHash({
    maxCompletionTokens: MAX_JUDGE_TOKENS,
    model: judgeModel,
    responseFormat: 'json_object',
    schema: 'writing-framework-judge-v2',
  });
  return {
    ...base,
    attemptCount: base.attemptCount + 1,
    latencyMs: base.latencyMs + judgeLatencyMs,
    promptTokens: base.promptTokens + (judge.usage?.prompt_tokens ?? 0),
    completionTokens: base.completionTokens + (judge.usage?.completion_tokens ?? 0),
    totalTokens: base.totalTokens + (judge.usage?.total_tokens ?? 0),
    finishReason: base.finishReason,
    judgeFinishReason: judge.choices[0]?.finish_reason ?? null,
    parseSuccess: success,
    schemaSuccess: success,
    judgeConfigHash,
  };
}

function resolveSourceCompleteness(
  evalCase: WritingFrameworkEvalCase,
): 'verified_visual' | 'text_only' | 'unverifiable' {
  if (evalCase.task === 'task2' || evalCase.surface === undefined || evalCase.surface === 'grading') {
    return 'text_only';
  }
  return 'imageUrl' in evalCase && evalCase.imageUrl ? 'verified_visual' : 'unverifiable';
}
