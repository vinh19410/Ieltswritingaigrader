import OpenAI from 'openai';

export const GRADING_OPENAI_TIMEOUT_MS = 120_000;
/**
 * SDK-level retries cover transport failures only (connection resets, timeouts, 5xx).
 * A response that arrives with HTTP 200 but fails schema or Task 1 enforcement is not
 * retried here; that recovery is driven by GRADING_OPENAI_MAX_ATTEMPTS in the service.
 */
export const GRADING_OPENAI_MAX_RETRIES = 1;
export const GRADING_OPENAI_MAX_ATTEMPTS = 2;

// gpt-6-luna is a reasoning model: its internal reasoning tokens count against
// max_completion_tokens. With the two added Task 2 blocks (logic-chain + sentence
// table) the visible output is also longer, so a tighter budget risks
// finish_reason=length, which the validator rejects. Headroom over the previous 8000.
export const GRADING_MAX_COMPLETION_TOKENS = 12000;

export const GRADING_DEFAULT_MODEL = 'gpt-6-luna';
export const VISION_DEFAULT_MODEL = 'gpt-6-luna';
export const OFFICIAL_OPENAI_BASE_URL = 'https://api.openai.com/v1';

export type OpenAiCredentials = {
  apiKey: string;
  baseURL: string | undefined;
};

export type VisionOpenAiRuntime = {
  model: string;
  apiKey: string;
  baseURL: string | undefined;
};

/** Minimal read surface so model resolution can be unit-tested without a Nest container. */
export type GradingModelConfigReader = {
  get<T = string>(key: string): T | undefined;
};

/**
 * Resolve the shared OPENAI_MODEL across grading, onboarding, and file extraction.
 * Trims surrounding whitespace so blank env vars fall back to GRADING_DEFAULT_MODEL.
 */
export function resolveSharedOpenAiModel(config: GradingModelConfigReader): string {
  return config.get<string>('OPENAI_MODEL')?.trim() || GRADING_DEFAULT_MODEL;
}

/**
 * Resolve the chat model for a grading request.
 *
 * Task 1 may be pointed at a stronger model through OPENAI_MODEL_TASK1 without a code
 * deploy; when that is unset it falls back to the shared OPENAI_MODEL. Task 2 always
 * uses OPENAI_MODEL so the override cannot change Task 2 grading by accident.
 */
export function resolveModelForTask(task: string, config: GradingModelConfigReader): string {
  const sharedModel = resolveSharedOpenAiModel(config);
  if (task !== 'task1') {
    return sharedModel;
  }
  return config.get<string>('OPENAI_MODEL_TASK1')?.trim() || sharedModel;
}

function trimConfig(config: GradingModelConfigReader, key: string): string | undefined {
  const value = config.get<string>(key)?.trim();
  return value ? value : undefined;
}

function resolveRequiredOpenAiApiKey(config: GradingModelConfigReader): string {
  const apiKey = trimConfig(config, 'OPENAI_API_KEY');
  if (!apiKey) {
    throw new Error('OPENAI_API_KEY environment variable is required');
  }
  return apiKey;
}

/**
 * Resolve and normalize OPENAI_API_KEY and OPENAI_BASE_URL for OpenAI client constructors.
 * Trims surrounding whitespace on both values, fails closed at boot when OPENAI_API_KEY is
 * missing or whitespace-only, and normalizes blank OPENAI_BASE_URL to undefined.
 */
export function resolveOpenAiCredentials(config: GradingModelConfigReader): OpenAiCredentials {
  return {
    apiKey: resolveRequiredOpenAiApiKey(config),
    baseURL: trimConfig(config, 'OPENAI_BASE_URL'),
  };
}

/**
 * Task 1 verified_visual rewrites only (grading, extract, and inventory keep
 * their own clients). Official OpenAI only: never inherit OPENAI_BASE_URL
 * (that is the old wokushop text gateway). Override with
 * OPENAI_VISION_BASE_URL when needed.
 */
export function resolveVisionRuntime(config: GradingModelConfigReader): VisionOpenAiRuntime {
  return {
    apiKey: resolveRequiredOpenAiApiKey(config),
    model:
      trimConfig(config, 'OPENAI_MODEL_TASK1')
      || trimConfig(config, 'OPENAI_MODEL')
      || VISION_DEFAULT_MODEL,
    // Always pass an explicit host. The OpenAI SDK falls back to
    // process.env.OPENAI_BASE_URL when baseURL is undefined, which would
    // send vision traffic back to wokushop.
    baseURL: trimConfig(config, 'OPENAI_VISION_BASE_URL') || OFFICIAL_OPENAI_BASE_URL,
  };
}

export function createGradingOpenAiClient(options: { apiKey: string; baseURL?: string }): OpenAI {
  return new OpenAI({
    apiKey: options.apiKey,
    // Explicit fallback prevents OpenAI SDK default parameter from bypassing
    // ConfigService via raw process.env.OPENAI_BASE_URL when baseURL is undefined.
    baseURL: options.baseURL?.trim() || OFFICIAL_OPENAI_BASE_URL,
    timeout: GRADING_OPENAI_TIMEOUT_MS,
    maxRetries: GRADING_OPENAI_MAX_RETRIES,
  });
}
