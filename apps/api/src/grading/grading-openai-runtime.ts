import OpenAI from 'openai';

export const GRADING_OPENAI_TIMEOUT_MS = 120_000;
/**
 * SDK-level retries cover transport failures only (connection resets, timeouts, 5xx).
 * A response that arrives with HTTP 200 but fails schema or Task 1 enforcement is not
 * retried here; that recovery is driven by GRADING_OPENAI_MAX_ATTEMPTS in the service.
 */
export const GRADING_OPENAI_MAX_RETRIES = 1;
export const GRADING_OPENAI_MAX_ATTEMPTS = 2;

export const GRADING_DEFAULT_MODEL = 'gpt-4o-mini';

/** Minimal read surface so model resolution can be unit-tested without a Nest container. */
export type GradingModelConfigReader = {
  get<T = string>(key: string): T | undefined;
};

/**
 * Resolve the chat model for a grading request.
 *
 * Task 1 may be pointed at a stronger model through OPENAI_MODEL_TASK1 without a code
 * deploy; when that is unset it falls back to the shared OPENAI_MODEL. Task 2 always
 * uses OPENAI_MODEL so the override cannot change Task 2 grading by accident.
 */
export function resolveModelForTask(task: string, config: GradingModelConfigReader): string {
  const sharedModel = config.get<string>('OPENAI_MODEL')?.trim() || GRADING_DEFAULT_MODEL;
  if (task !== 'task1') {
    return sharedModel;
  }
  return config.get<string>('OPENAI_MODEL_TASK1')?.trim() || sharedModel;
}

export function createGradingOpenAiClient(options: { apiKey: string; baseURL?: string }): OpenAI {
  return new OpenAI({
    apiKey: options.apiKey,
    baseURL: options.baseURL,
    timeout: GRADING_OPENAI_TIMEOUT_MS,
    maxRetries: GRADING_OPENAI_MAX_RETRIES,
  });
}
