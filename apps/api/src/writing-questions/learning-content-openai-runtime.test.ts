import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  LEARNING_CONTENT_DEFAULT_MODEL,
  isOfficialDeepSeekHost,
  resolveLearningContentRuntime,
} from './learning-content-openai-runtime';

function createConfig(values: Record<string, string | undefined>) {
  return {
    get<T = string>(key: string): T | undefined {
      return values[key] as T | undefined;
    },
  };
}

describe('isOfficialDeepSeekHost', () => {
  it('matches api.deepseek.com with or without a path', () => {
    assert.equal(isOfficialDeepSeekHost('https://api.deepseek.com'), true);
    assert.equal(isOfficialDeepSeekHost('https://api.deepseek.com/v1'), true);
    assert.equal(isOfficialDeepSeekHost('https://API.DEEPSEEK.COM/v1'), true);
  });

  it('treats empty, invalid, and other hosts as custom', () => {
    assert.equal(isOfficialDeepSeekHost(undefined), false);
    assert.equal(isOfficialDeepSeekHost(''), false);
    assert.equal(isOfficialDeepSeekHost('   '), false);
    assert.equal(isOfficialDeepSeekHost('test-value'), false);
    assert.equal(isOfficialDeepSeekHost('https://gateway.example.com/v1'), false);
  });
});

describe('resolveLearningContentRuntime', () => {
  it('defaults the model to Flash when LEARNING_CONTENT_MODEL is unset', () => {
    const runtime = resolveLearningContentRuntime(createConfig({ OPENAI_API_KEY: 'sk-openai' }));
    assert.equal(runtime.model, LEARNING_CONTENT_DEFAULT_MODEL);
    assert.equal(runtime.apiKey, 'sk-openai');
    assert.equal(runtime.baseURL, undefined);
  });

  it('trims a configured model name', () => {
    const runtime = resolveLearningContentRuntime(createConfig({
      LEARNING_CONTENT_MODEL: ' gpt-5.6-luna ',
      OPENAI_API_KEY: 'sk-openai',
    }));
    assert.equal(runtime.model, 'gpt-5.6-luna');
  });

  it('treats empty or whitespace model as Flash', () => {
    const empty = resolveLearningContentRuntime(createConfig({
      LEARNING_CONTENT_MODEL: '   ',
      OPENAI_API_KEY: 'sk-openai',
    }));
    assert.equal(empty.model, LEARNING_CONTENT_DEFAULT_MODEL);
  });

  it('falls back key and url to OPENAI_*', () => {
    const runtime = resolveLearningContentRuntime(createConfig({
      OPENAI_API_KEY: 'sk-openai',
      OPENAI_BASE_URL: 'https://gateway.example.com/v1',
    }));
    assert.equal(runtime.apiKey, 'sk-openai');
    assert.equal(runtime.baseURL, 'https://gateway.example.com/v1');
  });

  it('lets dedicated key and url win', () => {
    const runtime = resolveLearningContentRuntime(createConfig({
      LEARNING_CONTENT_API_KEY: 'sk-learning',
      LEARNING_CONTENT_BASE_URL: 'https://gateway.example.com/learning',
      OPENAI_API_KEY: 'sk-openai',
      OPENAI_BASE_URL: 'https://gateway.example.com/v1',
    }));
    assert.equal(runtime.apiKey, 'sk-learning');
    assert.equal(runtime.baseURL, 'https://gateway.example.com/learning');
  });

  it('constructs when only LEARNING_CONTENT_API_KEY is set', () => {
    const runtime = resolveLearningContentRuntime(createConfig({
      LEARNING_CONTENT_API_KEY: 'sk-learning',
    }));
    assert.equal(runtime.apiKey, 'sk-learning');
  });

  it('throws when both keys are missing', () => {
    assert.throws(
      () => resolveLearningContentRuntime(createConfig({})),
      /LEARNING_CONTENT_API_KEY or OPENAI_API_KEY is required/,
    );
  });

  it('refuses to send OPENAI_API_KEY to official DeepSeek', () => {
    assert.throws(
      () => resolveLearningContentRuntime(createConfig({
        LEARNING_CONTENT_BASE_URL: 'https://api.deepseek.com',
        OPENAI_API_KEY: 'sk-openai',
      })),
      /LEARNING_CONTENT_API_KEY is required for api.deepseek.com/,
    );
  });

  it('accepts official DeepSeek when a dedicated key is set', () => {
    const runtime = resolveLearningContentRuntime(createConfig({
      LEARNING_CONTENT_BASE_URL: 'https://api.deepseek.com/v1',
      LEARNING_CONTENT_API_KEY: 'sk-deepseek',
      OPENAI_API_KEY: 'sk-openai',
    }));
    assert.equal(runtime.apiKey, 'sk-deepseek');
    assert.equal(runtime.baseURL, 'https://api.deepseek.com/v1');
  });
});
