import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { OnboardingService } from './onboarding.service';

function createConfig(values: Record<string, string | undefined>) {
  return {
    get<T = string>(key: string): T | undefined {
      return values[key] as T | undefined;
    },
  };
}

function constructOnboardingService(values: Record<string, string | undefined>) {
  return new OnboardingService(
    {} as never,
    createConfig(values) as never,
    {} as never,
    {} as never,
  );
}

describe('OnboardingService constructor credentials', () => {
  it('throws at boot when OPENAI_API_KEY is missing, empty, or whitespace-only', () => {
    for (const rawKey of [undefined, '', '   ']) {
      assert.throws(
        () => constructOnboardingService({ OPENAI_API_KEY: rawKey }),
        /OPENAI_API_KEY environment variable is required/,
      );
    }
  });

  it('trims padded OPENAI_API_KEY and OPENAI_BASE_URL while preserving model, timeout, and maxRetries', () => {
    const defaultService = constructOnboardingService({
      OPENAI_API_KEY: '  sk-test-key  ',
      OPENAI_BASE_URL: '  https://gateway.example.com/v1  ',
    });

    assert.equal(defaultService['openai'].apiKey, 'sk-test-key');
    assert.equal(defaultService['openai'].baseURL, 'https://gateway.example.com/v1');
    assert.equal(defaultService['openai'].timeout, 25_000);
    assert.equal(defaultService['openai'].maxRetries, 2);
    assert.equal(defaultService['model'], 'gpt-6-luna');

    const customModelService = constructOnboardingService({
      OPENAI_API_KEY: 'sk-test-key',
      OPENAI_MODEL: '  custom-onboarding-model  ',
    });
    assert.equal(customModelService['model'], 'custom-onboarding-model');
  });

  it('resolves unset, empty, and whitespace-only OPENAI_BASE_URL to official OpenAI even when ambient process.env.OPENAI_BASE_URL is set', () => {
    const previousBaseUrl = process.env.OPENAI_BASE_URL;
    process.env.OPENAI_BASE_URL = 'https://ambient-proxy.example.com/v1';
    try {
      for (const rawBaseUrl of [undefined, '', '   ']) {
        const service = constructOnboardingService({
          OPENAI_API_KEY: 'sk-test-key',
          OPENAI_BASE_URL: rawBaseUrl,
        });
        assert.equal(service['openai'].baseURL, 'https://api.openai.com/v1');
      }
    } finally {
      if (previousBaseUrl === undefined) {
        delete process.env.OPENAI_BASE_URL;
      } else {
        process.env.OPENAI_BASE_URL = previousBaseUrl;
      }
    }
  });
});
