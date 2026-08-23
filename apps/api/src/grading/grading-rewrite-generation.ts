import type { EssaySubmission, LogicAnalysisItem, SentenceCorrection } from '@writebuddy/contracts';
import type { ObjectId } from 'mongodb';
import type OpenAI from 'openai';
import type { AiFailureCode } from '../ai-usage-log/ai-usage-log.types';
import type { AiUsageLogService } from '../ai-usage-log/ai-usage-log.service';
import { IELTS_WRITING_FRAMEWORK_VERSION } from '../ielts-writing-framework/ielts-writing-framework';
import { runValidatedWritingGeneration } from '../ielts-writing-framework/validated-writing-generation';
import {
  parseGeneratedRewriteResponse,
  type GeneratedRewriteResponse,
} from './grading-generated-rewrite-response';
import { buildFullEssayRewritePrompt } from './grading-rewrite-prompt-builder';
import type { UpgradedBands } from './grading-rewrite-score-metadata';
import type { GradingRewriteSource } from './grading-rewrite-source';
import { buildLearningContentCompletionParams } from '../writing-questions/learning-content-completion-params';

// Token cap covers a full rewritten essay + 10 collocations. DeepSeek uses
// max_tokens; official OpenAI vision still uses max_completion_tokens.
const REWRITE_MAX_COMPLETION_TOKENS = 12000;

/** Total wall-clock budget across the initial + repair OpenAI calls combined. */
export const REWRITE_WALL_BUDGET_MS = 90_000;

/** Typed error raised when the combined initial+repair OpenAI calls exceed the wall budget. */
export class RewriteWallBudgetExceededError extends Error {
  constructor() {
    super('Rewrite generation exceeded the 90s wall-clock budget');
    this.name = 'RewriteWallBudgetExceededError';
  }
}

/** Races a promise against a deadline, rejecting with `onTimeout()` if the deadline wins. */
export function withTimeout<T>(promise: Promise<T>, timeoutMs: number, onTimeout: () => Error): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(onTimeout()), timeoutMs);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

export async function generateValidatedGradingRewrite(options: {
  aiUsageLogService: AiUsageLogService;
  essayId: ObjectId;
  essaySubmission: EssaySubmission;
  model: string;
  openai: OpenAI;
  originalBands: UpgradedBands | null;
  rewriteSource: GradingRewriteSource;
  /** DeepSeek host for text rewrites. Only read on the text path. */
  providerBaseURL?: string;
  userId: string;
  // Task 2 feedback already diagnosed at grading time; forwarded into the rewrite prompt so the
  // new essay realizes the same sentence corrections and reasoning chains. Undefined for Task 1
  // and legacy grading results missing these fields.
  sentenceCorrections?: SentenceCorrection[];
  logicAnalysis?: LogicAnalysisItem[];
  now?: () => number;
}): Promise<GeneratedRewriteResponse> {
  const now = options.now ?? Date.now;
  const startedAt = now();
  const responses = new Map<string, OpenAI.Chat.Completions.ChatCompletion>();
  // Populated by validate() for the attempt currently in flight and read back by the immediately
  // following onAttempt() call — runValidatedWritingGeneration awaits each attempt sequentially,
  // so a single mutable slot is safe without attempt-keyed bookkeeping.
  let lastFailureCode: AiFailureCode | undefined;

  const generated = await runValidatedWritingGeneration({
    callModel: async ({ attemptKind, previousIssues }) => {
      const remainingMs = REWRITE_WALL_BUDGET_MS - (now() - startedAt);
      if (remainingMs <= 0) {
        throw new RewriteWallBudgetExceededError();
      }

      const { system, user } = buildFullEssayRewritePrompt(options.essaySubmission, options.originalBands, {
        sourceCompleteness: options.rewriteSource.sourceCompleteness,
        repairIssues: attemptKind === 'repair' ? previousIssues : [],
        sentenceCorrections: options.sentenceCorrections,
        logicAnalysis: options.logicAnalysis,
      });
      const imageUrl = options.rewriteSource.imageUrl;
      const hasVisual = typeof imageUrl === 'string' && imageUrl.length > 0;
      const request = hasVisual
        ? {
            model: options.model,
            messages: [
              { role: 'system' as const, content: system },
              {
                role: 'user' as const,
                content: [
                  { type: 'text', text: user },
                  { type: 'image_url', image_url: { url: imageUrl } },
                ] satisfies OpenAI.Chat.Completions.ChatCompletionContentPart[],
              },
            ],
            response_format: { type: 'json_object' as const },
            max_completion_tokens: REWRITE_MAX_COMPLETION_TOKENS,
          }
        : buildLearningContentCompletionParams({
            model: options.model,
            messages: [
              { role: 'system', content: system },
              { role: 'user', content: user },
            ],
            maxTokens: REWRITE_MAX_COMPLETION_TOKENS,
            baseURL: options.providerBaseURL,
          });
      const response = await withTimeout(
        options.openai.chat.completions.create(request),
        remainingMs,
        () => new RewriteWallBudgetExceededError(),
      );
      responses.set(attemptKind, response);
      return response.choices[0]?.message?.content ?? '';
    },
    validate: (aiText) => {
      const result = parseGeneratedRewriteResponse(
        aiText,
        options.essaySubmission.task,
        options.originalBands,
        { enforceFramework: true },
      );
      if (result.ok) {
        return { ok: true as const, value: result.data };
      }
      lastFailureCode = result.code;
      return { ok: false as const, issues: [result.reason] };
    },
    onAttempt: async (event) => {
      const response = responses.get(event.attemptKind);
      // Provider-error attempts never reach validate(), so lastFailureCode would otherwise be
      // stale from a prior attempt — classify those from providerError instead.
      const failureCode = event.validationOutcome === 'valid'
        ? undefined
        : event.validationOutcome === 'provider_error'
          ? (event.providerError instanceof RewriteWallBudgetExceededError ? 'timeout' as const : 'provider' as const)
          : lastFailureCode;
      await options.aiUsageLogService.logUsageAsync({
        userId: options.userId,
        type: 'grading_rewrite',
        referenceId: options.essayId,
        model: options.model,
        promptTokens: response?.usage?.prompt_tokens ?? 0,
        completionTokens: response?.usage?.completion_tokens ?? 0,
        totalTokens: response?.usage?.total_tokens ?? 0,
        latencyMs: event.latencyMs,
        success: event.validationOutcome === 'valid',
        error: event.validationOutcome === 'valid'
          ? undefined
          : (event.issues.join(',') || String(event.providerError ?? 'provider error')).slice(0, 300),
        frameworkVersion: IELTS_WRITING_FRAMEWORK_VERSION,
        attemptKind: event.attemptKind,
        validationOutcome: event.validationOutcome,
        sourceCompleteness: options.rewriteSource.sourceCompleteness,
        failureCode,
      });
    },
  });

  return generated.value;
}
