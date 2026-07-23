import type { EssaySubmission } from '@writebuddy/contracts';
import type { ObjectId } from 'mongodb';
import type OpenAI from 'openai';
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

const REWRITE_MAX_COMPLETION_TOKENS = 3000;

export async function generateValidatedGradingRewrite(options: {
  aiUsageLogService: AiUsageLogService;
  essayId: ObjectId;
  essaySubmission: EssaySubmission;
  model: string;
  openai: OpenAI;
  originalBands: UpgradedBands | null;
  rewriteSource: GradingRewriteSource;
  userId: string;
}): Promise<GeneratedRewriteResponse> {
  const responses = new Map<string, OpenAI.Chat.Completions.ChatCompletion>();
  const generated = await runValidatedWritingGeneration({
    callModel: async ({ attemptKind, previousIssues }) => {
      const { system, user } = buildFullEssayRewritePrompt(options.essaySubmission, options.originalBands, {
        sourceCompleteness: options.rewriteSource.sourceCompleteness,
        repairIssues: attemptKind === 'repair' ? previousIssues : [],
      });
      const userContent: OpenAI.Chat.Completions.ChatCompletionContentPart[] = options.rewriteSource.imageUrl
        ? [
            { type: 'text', text: user },
            { type: 'image_url', image_url: { url: options.rewriteSource.imageUrl } },
          ]
        : [{ type: 'text', text: user }];
      const response = await options.openai.chat.completions.create({
        model: options.model,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: userContent },
        ],
        response_format: { type: 'json_object' },
        max_completion_tokens: REWRITE_MAX_COMPLETION_TOKENS,
      });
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
      return result.ok
        ? { ok: true as const, value: result.data }
        : { ok: false as const, issues: [result.reason] };
    },
    onAttempt: async (event) => {
      const response = responses.get(event.attemptKind);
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
      });
    },
  });

  return generated.value;
}
