export const LEARNING_CONTENT_DEFAULT_MODEL = 'gpt-6-luna';

const OFFICIAL_OPENAI_BASE_URL = 'https://api.openai.com/v1';

/** Minimal read surface so resolution can be unit-tested without a Nest container. */
export type LearningContentConfigReader = {
  get<T = string>(key: string): T | undefined;
};

export type LearningContentRuntime = {
  model: string;
  apiKey: string;
  baseURL: string;
};

function trimEnv(config: LearningContentConfigReader, key: string): string | undefined {
  const value = config.get<string>(key)?.trim();
  return value ? value : undefined;
}

/**
 * Learning content (guide, collocations, sample essay) and text rewrites share the key,
 * URL and model of grading, so a key can never be paired with another provider's URL.
 * The URL is always explicit: without one, the OpenAI SDK reads the environment itself.
 */
export function resolveLearningContentRuntime(
  config: LearningContentConfigReader,
): LearningContentRuntime {
  const apiKey = trimEnv(config, 'OPENAI_API_KEY');
  if (!apiKey) {
    throw new Error('OPENAI_API_KEY is required for learning content and text rewrites');
  }

  return {
    model: trimEnv(config, 'OPENAI_MODEL') || LEARNING_CONTENT_DEFAULT_MODEL,
    apiKey,
    baseURL: trimEnv(config, 'OPENAI_BASE_URL') || OFFICIAL_OPENAI_BASE_URL,
  };
}
