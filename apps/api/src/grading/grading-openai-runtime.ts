import OpenAI from 'openai';

export const GRADING_OPENAI_TIMEOUT_MS = 60_000;
export const GRADING_OPENAI_MAX_RETRIES = 0;
export const GRADING_OPENAI_MAX_ATTEMPTS = 1;

export function createGradingOpenAiClient(options: { apiKey: string; baseURL?: string }): OpenAI {
  return new OpenAI({
    apiKey: options.apiKey,
    baseURL: options.baseURL,
    timeout: GRADING_OPENAI_TIMEOUT_MS,
    maxRetries: GRADING_OPENAI_MAX_RETRIES,
  });
}
