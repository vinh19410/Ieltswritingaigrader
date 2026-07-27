import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  GRADING_DEFAULT_MODEL,
  GRADING_OPENAI_MAX_ATTEMPTS,
  GRADING_OPENAI_MAX_RETRIES,
  GRADING_OPENAI_TIMEOUT_MS,
  resolveModelForTask,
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

    assert.equal(resolveModelForTask('task1', config), GRADING_DEFAULT_MODEL);
    assert.equal(resolveModelForTask('task2', config), GRADING_DEFAULT_MODEL);
  });

  it('trims surrounding whitespace from configured model names', () => {
    const config = createConfig({ OPENAI_MODEL: ' shared-model ' });

    assert.equal(resolveModelForTask('task2', config), 'shared-model');
  });
});
