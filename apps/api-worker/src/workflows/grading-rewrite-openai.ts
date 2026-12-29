import OpenAI from 'openai';
import type { GradingRewriteResponse } from '@writebuddy/contracts';
import {
  buildFullEssayRewritePrompt,
  parseGeneratedRewriteResponse,
} from '@writebuddy/domain';
import type { WorkerEnv } from '../env';
import type { WorkerDeps } from '../types';
import type { LoadedRewriteInput, TokenUsageSummary } from './grading-types';

export const OFFICIAL_OPENAI_BASE_URL = 'https://api.openai.com/v1';
export const DEFAULT_GRADING_MODEL = 'gpt-6-luna';
export const GRADING_OPENAI_TIMEOUT_MS = 120_000;
const REWRITE_MAX_COMPLETION_TOKENS = 8_000;

export type OpenAiOnlyEnv = Omit<WorkerEnv, 'DB'>;

export function createZeroRetryOpenAi(
  apiKey: string,
  baseURL: string | undefined,
  deps?: Pick<WorkerDeps, 'fetchFn'>,
): OpenAI {
  return new OpenAI({
    apiKey,
    baseURL: baseURL?.trim() || OFFICIAL_OPENAI_BASE_URL,
    maxRetries: 0,
    timeout: GRADING_OPENAI_TIMEOUT_MS,
    ...(deps?.fetchFn ? { fetch: deps.fetchFn } : {}),
  });
}

interface OpenAiCredentials {
  apiKey: string;
  baseURL: string;
}

/**
 * For reading a Task 1 question image and for rewriting an essay with that image.
 * A dedicated vision key never goes to OPENAI_BASE_URL, which belongs to OPENAI_API_KEY.
 */
export function resolveVisionCredentials(env: OpenAiOnlyEnv): OpenAiCredentials {
  const visionKey = env.OPENAI_VISION_API_KEY?.trim();
  const visionBaseUrl = env.OPENAI_VISION_BASE_URL?.trim();
  if (visionKey) {
    return { apiKey: visionKey, baseURL: visionBaseUrl || OFFICIAL_OPENAI_BASE_URL };
  }
  const apiKey = env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('OPENAI_API_KEY or OPENAI_VISION_API_KEY is required for Task 1 images');
  }
  return {
    apiKey,
    baseURL: visionBaseUrl || env.OPENAI_BASE_URL?.trim() || OFFICIAL_OPENAI_BASE_URL,
  };
}

/**
 * For rewriting an essay without an image. The learning-content key and URL only work as a pair:
 * filling a missing half from OPENAI_* would send a key to another provider.
 */
function resolveTextRewriteCredentials(env: OpenAiOnlyEnv): OpenAiCredentials {
  const learningKey = env.LEARNING_CONTENT_API_KEY?.trim();
  const learningBaseUrl = env.LEARNING_CONTENT_BASE_URL?.trim();
  if (learningKey && learningBaseUrl) return { apiKey: learningKey, baseURL: learningBaseUrl };
  if (learningKey) {
    throw new Error('LEARNING_CONTENT_BASE_URL is required when LEARNING_CONTENT_API_KEY is set');
  }
  if (learningBaseUrl) {
    throw new Error('LEARNING_CONTENT_API_KEY is required when LEARNING_CONTENT_BASE_URL is set');
  }

  const apiKey = env.OPENAI_API_KEY?.trim();
  if (!apiKey) throw new Error('OPENAI_API_KEY is required for rewrite');
  return { apiKey, baseURL: env.OPENAI_BASE_URL?.trim() || OFFICIAL_OPENAI_BASE_URL };
}

/** Some gateways echo the rejected key, and provider errors reach the logs and D1. */
export function redactApiKey(error: unknown, apiKey: string | undefined): unknown {
  if (apiKey && error instanceof Error && error.message.includes(apiKey)) {
    error.message = error.message.replaceAll(apiKey, '[redacted]');
  }
  return error;
}

export async function runRewriteOpenAi(
  loaded: LoadedRewriteInput,
  env: OpenAiOnlyEnv,
  deps?: Pick<WorkerDeps, 'fetchFn' | 'rewriteWithOpenAi'>,
): Promise<{ rewrite: GradingRewriteResponse; usage: TokenUsageSummary }> {
  const { system, user } = buildFullEssayRewritePrompt(loaded.essay, loaded.originalBands, {
    sourceCompleteness: loaded.sourceCompleteness,
    sentenceCorrections: loaded.sentenceCorrections,
    logicAnalysis: loaded.logicAnalysis,
  });

  const hasVisual = Boolean(loaded.visualImageUrl);
  const sharedModel = env.OPENAI_MODEL?.trim() || DEFAULT_GRADING_MODEL;
  const model = hasVisual
    ? env.OPENAI_VISION_MODEL?.trim() || env.OPENAI_MODEL_TASK1?.trim() || sharedModel
    : env.LEARNING_CONTENT_MODEL?.trim() || sharedModel;

  let aiText: string;
  let usage: TokenUsageSummary;

  if (deps?.rewriteWithOpenAi) {
    const mocked = await deps.rewriteWithOpenAi(
      { essay: loaded.essay, model, system, user, visualImageUrl: loaded.visualImageUrl },
      env as WorkerEnv,
    );
    aiText = mocked.content;
    usage = mocked.usage;
  } else {
    const { apiKey, baseURL } = hasVisual
      ? resolveVisionCredentials(env)
      : resolveTextRewriteCredentials(env);
    const client = createZeroRetryOpenAi(apiKey, baseURL, deps);
    const userContent = loaded.visualImageUrl
      ? [
          { type: 'text' as const, text: user },
          { type: 'image_url' as const, image_url: { url: loaded.visualImageUrl } },
        ]
      : user;

    const response = await client.chat.completions.create({
      model,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: userContent },
      ],
      response_format: { type: 'json_object' },
      max_completion_tokens: REWRITE_MAX_COMPLETION_TOKENS,
    }).catch((error: unknown) => {
      throw redactApiKey(error, apiKey);
    });
    aiText = response.choices[0]?.message?.content ?? '';
    usage = {
      model,
      promptTokens: response.usage?.prompt_tokens ?? 0,
      completionTokens: response.usage?.completion_tokens ?? 0,
      totalTokens: response.usage?.total_tokens ?? 0,
    };
  }

  const parsed = parseGeneratedRewriteResponse(aiText, loaded.essay.task, loaded.originalBands, {
    enforceFramework: true,
  });
  if (!parsed.ok) {
    throw new Error(`REWRITE_INVALID:${parsed.code}:${parsed.reason}`);
  }

  return { rewrite: parsed.data, usage };
}
