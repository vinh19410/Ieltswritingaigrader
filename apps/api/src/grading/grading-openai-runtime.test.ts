import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  createGradingOpenAiClient,
  GRADING_DEFAULT_MODEL,
  GRADING_MAX_COMPLETION_TOKENS,
  GRADING_OPENAI_MAX_ATTEMPTS,
  GRADING_OPENAI_MAX_RETRIES,
  GRADING_OPENAI_TIMEOUT_MS,
  resolveModelForTask,
  resolveOpenAiCredentials,
  resolveSharedOpenAiModel,
  resolveVisionRuntime,
  VISION_DEFAULT_MODEL,
  OFFICIAL_OPENAI_BASE_URL,
} from './grading-openai-runtime';

function createConfig(values: Record<string, string | undefined>) {
  return {
    get<T = string>(key: string): T | undefined {
      return values[key] as T | undefined;
    },
  };
}

describe('grading OpenAI runtime budget', () => {
  it('allows a long Task 1 completion plus one transport retry within the request budget', () => {
    assert.equal(GRADING_OPENAI_TIMEOUT_MS, 120_000);
    assert.equal(GRADING_OPENAI_MAX_RETRIES, 1);
    assert.equal(GRADING_OPENAI_MAX_ATTEMPTS, 2);
    assert.equal(GRADING_MAX_COMPLETION_TOKENS, 12000);
  });
});

describe('resolveSharedOpenAiModel', () => {
  it('returns the configured OPENAI_MODEL trimmed of surrounding whitespace', () => {
    const config = createConfig({ OPENAI_MODEL: '  custom-shared-model  ' });

    assert.equal(resolveSharedOpenAiModel(config), 'custom-shared-model');
  });

  it('falls back to gpt-6-luna when OPENAI_MODEL is unset', () => {
    const config = createConfig({});

    assert.equal(GRADING_DEFAULT_MODEL, 'gpt-6-luna');
    assert.equal(resolveSharedOpenAiModel(config), 'gpt-6-luna');
  });

  it('falls back to gpt-6-luna when OPENAI_MODEL contains only whitespace', () => {
    const config = createConfig({ OPENAI_MODEL: '   ' });

    assert.equal(resolveSharedOpenAiModel(config), 'gpt-6-luna');
  });
});

describe('resolveModelForTask', () => {
  it('sends task 1 to its dedicated model when one is configured', () => {
    const config = createConfig({ OPENAI_MODEL: 'shared-model', OPENAI_MODEL_TASK1: 'task1-model' });

    assert.equal(resolveModelForTask('task1', config), 'task1-model');
  });

  it('falls back to the shared model for task 1 when no override is configured', () => {
    const config = createConfig({ OPENAI_MODEL: 'shared-model' });

    assert.equal(resolveModelForTask('task1', config), 'shared-model');
  });

  it('treats a blank override as unset so an empty env var cannot break grading', () => {
    const config = createConfig({ OPENAI_MODEL: 'shared-model', OPENAI_MODEL_TASK1: '   ' });

    assert.equal(resolveModelForTask('task1', config), 'shared-model');
  });

  it('keeps task 2 on the shared model even when the task 1 override is set', () => {
    const config = createConfig({ OPENAI_MODEL: 'shared-model', OPENAI_MODEL_TASK1: 'task1-model' });

    assert.equal(resolveModelForTask('task2', config), 'shared-model');
  });

  it('falls back to the built-in default when nothing is configured', () => {
    const config = createConfig({});

    assert.equal(GRADING_DEFAULT_MODEL, 'gpt-6-luna');
    assert.equal(resolveModelForTask('task1', config), GRADING_DEFAULT_MODEL);
    assert.equal(resolveModelForTask('task2', config), GRADING_DEFAULT_MODEL);
  });

  it('trims surrounding whitespace from configured model names', () => {
    const config = createConfig({ OPENAI_MODEL: ' shared-model ' });

    assert.equal(resolveModelForTask('task2', config), 'shared-model');
  });
});

describe('resolveVisionRuntime', () => {
  it('defaults to luna on official OpenAI and ignores OPENAI_BASE_URL', () => {
    const runtime = resolveVisionRuntime(createConfig({
      OPENAI_API_KEY: 'sk-openai',
      OPENAI_BASE_URL: 'https://llm.wokushop.com/v1',
      OPENAI_MODEL: 'gpt-6-luna',
    }));

    assert.equal(runtime.apiKey, 'sk-openai');
    assert.equal(runtime.model, 'gpt-6-luna');
    assert.equal(runtime.baseURL, OFFICIAL_OPENAI_BASE_URL);
  });

  it('uses OPENAI_VISION_BASE_URL when set and prefers TASK1 model', () => {
    const runtime = resolveVisionRuntime(createConfig({
      OPENAI_API_KEY: 'sk-openai',
      OPENAI_VISION_BASE_URL: 'https://api.openai.com/v1',
      OPENAI_MODEL: 'shared-model',
      OPENAI_MODEL_TASK1: 'task1-vision',
    }));

    assert.equal(runtime.model, 'task1-vision');
    assert.equal(runtime.baseURL, 'https://api.openai.com/v1');
  });

  it('defaults the model to luna when OPENAI_MODEL is unset', () => {
    const runtime = resolveVisionRuntime(createConfig({ OPENAI_API_KEY: 'sk-openai' }));
    assert.equal(VISION_DEFAULT_MODEL, 'gpt-6-luna');
    assert.equal(runtime.model, VISION_DEFAULT_MODEL);
  });

  it('trims surrounding whitespace on OPENAI_API_KEY and never reads OPENAI_BASE_URL', () => {
    const keysRead: string[] = [];
    const runtime = resolveVisionRuntime({
      get<T = string>(key: string): T | undefined {
        keysRead.push(key);
        if (key === 'OPENAI_API_KEY') return '  sk-openai  ' as T;
        if (key === 'OPENAI_BASE_URL') return 'https://llm.wokushop.com/v1' as T;
        return undefined;
      },
    });

    assert.equal(runtime.apiKey, 'sk-openai');
    assert.equal(keysRead.includes('OPENAI_BASE_URL'), false);
  });

  it('throws when OPENAI_API_KEY is missing or whitespace-only', () => {
    assert.throws(
      () => resolveVisionRuntime(createConfig({})),
      /OPENAI_API_KEY environment variable is required/,
    );
    assert.throws(
      () => resolveVisionRuntime(createConfig({ OPENAI_API_KEY: '   ' })),
      /OPENAI_API_KEY environment variable is required/,
    );
  });
});

describe('resolveOpenAiCredentials', () => {
  it('returns trimmed apiKey and undefined baseURL when OPENAI_BASE_URL is unset', () => {
    const credentials = resolveOpenAiCredentials(createConfig({
      OPENAI_API_KEY: '  sk-live-key  ',
    }));

    assert.equal(credentials.apiKey, 'sk-live-key');
    assert.equal(credentials.baseURL, undefined);
  });

  it('normalizes empty and whitespace-only OPENAI_BASE_URL to undefined', () => {
    const empty = resolveOpenAiCredentials(createConfig({
      OPENAI_API_KEY: 'sk-live-key',
      OPENAI_BASE_URL: '',
    }));
    const whitespace = resolveOpenAiCredentials(createConfig({
      OPENAI_API_KEY: 'sk-live-key',
      OPENAI_BASE_URL: '   \t\n  ',
    }));

    assert.equal(empty.baseURL, undefined);
    assert.equal(whitespace.baseURL, undefined);
  });

  it('trims surrounding whitespace on a configured OPENAI_BASE_URL', () => {
    const credentials = resolveOpenAiCredentials(createConfig({
      OPENAI_API_KEY: 'sk-live-key',
      OPENAI_BASE_URL: '  https://gateway.example.com/v1  ',
    }));

    assert.equal(credentials.baseURL, 'https://gateway.example.com/v1');
  });

  it('throws when OPENAI_API_KEY is unset, empty, or whitespace-only', () => {
    for (const rawKey of [undefined, '', '   ']) {
      assert.throws(
        () => resolveOpenAiCredentials(createConfig({ OPENAI_API_KEY: rawKey })),
        /OPENAI_API_KEY environment variable is required/,
      );
    }
  });
});

describe('createGradingOpenAiClient', () => {
  it('falls back to OFFICIAL_OPENAI_BASE_URL when baseURL is undefined without leaking ambient process.env.OPENAI_BASE_URL', () => {
    const previousBaseUrl = process.env.OPENAI_BASE_URL;
    process.env.OPENAI_BASE_URL = 'https://ambient-proxy.example.com/v1';
    try {
      const client = createGradingOpenAiClient({ apiKey: 'sk-test', baseURL: undefined });
      assert.equal(client.baseURL, OFFICIAL_OPENAI_BASE_URL);
      assert.equal(client.timeout, GRADING_OPENAI_TIMEOUT_MS);
      assert.equal(client.maxRetries, GRADING_OPENAI_MAX_RETRIES);
    } finally {
      if (previousBaseUrl === undefined) {
        delete process.env.OPENAI_BASE_URL;
      } else {
        process.env.OPENAI_BASE_URL = previousBaseUrl;
      }
    }
  });
});
