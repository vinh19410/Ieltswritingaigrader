import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { GRADING_DEFAULT_MODEL } from '../grading/grading-openai-runtime';
import { resolveLearningContentRuntime } from './learning-content-openai-runtime';

function createConfig(values: Record<string, string | undefined>) {
  return {
    get<T = string>(key: string): T | undefined {
      return values[key] as T | undefined;
    },
  };
}

describe('resolveLearningContentRuntime', () => {
  it('uses official OpenAI and the grading default model when only the key is set', () => {
    assert.deepEqual(resolveLearningContentRuntime(createConfig({ OPENAI_API_KEY: 'sk-openai' })), {
      model: GRADING_DEFAULT_MODEL,
      apiKey: 'sk-openai',
      baseURL: 'https://api.openai.com/v1',
    });
  });

  it('shares the trimmed OPENAI_* settings with grading', () => {
    const runtime = resolveLearningContentRuntime(createConfig({
      OPENAI_API_KEY: ' sk-openai\n',
      OPENAI_BASE_URL: ' https://gateway.example.com/v1 ',
      OPENAI_MODEL: ' gpt-5.6-luna ',
    }));
    assert.deepEqual(runtime, {
      model: 'gpt-5.6-luna',
      apiKey: 'sk-openai',
      baseURL: 'https://gateway.example.com/v1',
    });
  });

  it('treats blank settings as unset', () => {
    const runtime = resolveLearningContentRuntime(createConfig({
      OPENAI_API_KEY: 'sk-openai',
      OPENAI_BASE_URL: ' ',
      OPENAI_MODEL: '   ',
    }));
    assert.equal(runtime.model, GRADING_DEFAULT_MODEL);
    assert.equal(runtime.baseURL, 'https://api.openai.com/v1');
  });

  it('ignores leftover LEARNING_CONTENT_* settings', () => {
    const runtime = resolveLearningContentRuntime(createConfig({
      OPENAI_API_KEY: 'sk-openai',
      LEARNING_CONTENT_API_KEY: 'sk-deepseek',
      LEARNING_CONTENT_BASE_URL: 'https://api.deepseek.com',
      LEARNING_CONTENT_MODEL: 'deepseek-v4-flash',
    }));
    assert.deepEqual(runtime, {
      model: GRADING_DEFAULT_MODEL,
      apiKey: 'sk-openai',
      baseURL: 'https://api.openai.com/v1',
    });
  });

  it('requires OPENAI_API_KEY even when an old learning-content key is set', () => {
    for (const values of [{}, { OPENAI_API_KEY: '  ' }, { LEARNING_CONTENT_API_KEY: 'sk-learning' }]) {
      assert.throws(() => resolveLearningContentRuntime(createConfig(values)), /^Error: OPENAI_API_KEY is required/);
    }
  });
});
