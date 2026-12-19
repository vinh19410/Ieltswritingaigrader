export const LEARNING_CONTENT_DEFAULT_MODEL = 'deepseek-v4-flash';

/** Minimal read surface so resolution can be unit-tested without a Nest container. */
export type LearningContentConfigReader = {
  get<T = string>(key: string): T | undefined;
};

export type LearningContentRuntime = {
  model: string;
  apiKey: string;
  baseURL: string | undefined;
};

export function isOfficialDeepSeekHost(baseURL?: string): boolean {
  if (!baseURL?.trim()) return false;
  try {
    const parsed = new URL(baseURL.trim());
    return parsed.hostname.toLowerCase() === 'api.deepseek.com';
  } catch {
    return false;
  }
}

function trimEnv(config: LearningContentConfigReader, key: string): string | undefined {
  const value = config.get<string>(key)?.trim();
  return value ? value : undefined;
}

/**
 * Isolate the three learning surfaces from grading's OPENAI_MODEL.
 * Model never falls back to OPENAI_MODEL. Official DeepSeek host requires a
 * dedicated LEARNING_CONTENT_API_KEY so the grading key is never sent there.
 */
export function resolveLearningContentRuntime(
  config: LearningContentConfigReader,
): LearningContentRuntime {
  const model = trimEnv(config, 'LEARNING_CONTENT_MODEL') || LEARNING_CONTENT_DEFAULT_MODEL;
  const baseURL = trimEnv(config, 'LEARNING_CONTENT_BASE_URL') || trimEnv(config, 'OPENAI_BASE_URL');
  const dedicatedKey = trimEnv(config, 'LEARNING_CONTENT_API_KEY');

  if (isOfficialDeepSeekHost(baseURL) && !dedicatedKey) {
    throw new Error('LEARNING_CONTENT_API_KEY is required for api.deepseek.com');
  }

  const apiKey = dedicatedKey || trimEnv(config, 'OPENAI_API_KEY');
  if (!apiKey) {
    throw new Error('LEARNING_CONTENT_API_KEY or OPENAI_API_KEY is required');
  }

  return { model, apiKey, baseURL };
}
