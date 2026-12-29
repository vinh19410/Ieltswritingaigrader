import { afterEach, describe, expect, it, vi } from 'vitest';
import type { WorkerEnv } from '../src/env';
import { completeLearningChat } from '../src/services/learning-content-ai';
import { DEFAULT_GRADING_MODEL } from '../src/workflows/grading-rewrite-openai';

/** Settings from when learning content ran on DeepSeek. A deployed Worker may still have them. */
const LEFTOVER_ENV = {
  LEARNING_CONTENT_API_KEY: 'deepseek-key',
  LEARNING_CONTENT_BASE_URL: 'https://api.deepseek.com',
  LEARNING_CONTENT_MODEL: 'deepseek-v4-flash',
};

describe('learning content provider request', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each<[string, Partial<WorkerEnv>, { base: string; model: string }]>([
    [
      'only the key',
      { OPENAI_API_KEY: 'shared-key' },
      { base: 'https://api.openai.com/v1', model: DEFAULT_GRADING_MODEL },
    ],
    [
      'the grading gateway and model',
      { OPENAI_API_KEY: 'shared-key', OPENAI_BASE_URL: 'https://gateway.example/v1', OPENAI_MODEL: 'shared-model' },
      { base: 'https://gateway.example/v1', model: 'shared-model' },
    ],
  ])('uses OPENAI_* with %s and ignores leftover settings', async (_label, overrides, expected) => {
    const calls: Array<{ url: string; authorization: string | null; body: unknown }> = [];
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      calls.push({
        url: input instanceof Request ? input.url : String(input),
        authorization: new Headers(init?.headers).get('authorization'),
        body: JSON.parse(String(init?.body)),
      });
      return Response.json({ choices: [{ message: { content: '{}' }, finish_reason: 'stop' }] });
    });
    const messages = [{ role: 'user' as const, content: 'Return JSON.' }];

    const result = await completeLearningChat(
      { ...LEFTOVER_ENV, ...overrides } as unknown as WorkerEnv,
      undefined,
      messages,
      6_000,
    );

    expect(result).toEqual({ content: '{}', finishReason: 'stop' });
    expect(calls).toEqual([
      {
        url: `${expected.base}/chat/completions`,
        authorization: 'Bearer shared-key',
        body: {
          model: expected.model,
          messages,
          response_format: { type: 'json_object' },
          max_completion_tokens: 6_000,
        },
      },
    ]);
  });
});
