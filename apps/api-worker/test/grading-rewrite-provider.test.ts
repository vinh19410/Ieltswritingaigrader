import { describe, expect, it } from 'vitest';
import type { WorkerEnv } from '../src/env';
import type { FetchFn } from '../src/types';
import { runRewriteOpenAi } from '../src/workflows/grading-rewrite-openai';
import type { LoadedRewriteInput } from '../src/workflows/grading-types';
import { SAMPLE_ESSAY_TEXT } from './grading-test-helpers';

const IMAGE_URL = 'https://cms.youpass.vn/assets/map.png';

const TASK1_WITH_IMAGE: LoadedRewriteInput = {
  kind: 'rewrite',
  submissionId: '000000000000000000000001',
  essay: { content: SAMPLE_ESSAY_TEXT, question: 'The maps show a village.', task: 'task1', type: 'map' },
  originalBands: null,
  sourceCompleteness: 'verified_visual',
  visualImageUrl: IMAGE_URL,
};

const TASK1_WITHOUT_IMAGE: LoadedRewriteInput = {
  ...TASK1_WITH_IMAGE,
  sourceCompleteness: 'unverifiable',
  visualImageUrl: undefined,
};

/** The provider always answers 401, so each rewrite stops right after its one request. */
async function captureRequest(loaded: LoadedRewriteInput, overrides: Partial<WorkerEnv>) {
  const calls: Array<{ url: string; authorization: string | null; body: string }> = [];
  const fetchFn: FetchFn = async (input, init) => {
    calls.push({
      url: input instanceof Request ? input.url : String(input),
      authorization: new Headers(init?.headers).get('authorization'),
      body: String(init?.body),
    });
    return Response.json({ error: { message: 'rejected' } }, { status: 401 });
  };
  await expect(runRewriteOpenAi(loaded, overrides as WorkerEnv, { fetchFn })).rejects.toThrow('401');
  expect(calls).toHaveLength(1);
  return calls[0]!;
}

describe('rewrite provider request', () => {
  it.each<[string, Partial<WorkerEnv>, { key: string; base: string }]>([
    [
      'only the shared key',
      { OPENAI_API_KEY: 'shared-key' },
      { key: 'shared-key', base: 'https://api.openai.com/v1' },
    ],
    [
      'the shared key and its gateway, next to a learning-content key without its URL',
      {
        OPENAI_API_KEY: 'shared-key',
        OPENAI_BASE_URL: 'https://gateway.example/v1',
        LEARNING_CONTENT_API_KEY: 'learning-key',
      },
      { key: 'shared-key', base: 'https://gateway.example/v1' },
    ],
    [
      'the shared key, its gateway and blank vision settings',
      {
        OPENAI_API_KEY: 'shared-key',
        OPENAI_BASE_URL: ' https://gateway.example/v1 ',
        OPENAI_VISION_API_KEY: ' ',
        OPENAI_VISION_BASE_URL: '',
      },
      { key: 'shared-key', base: 'https://gateway.example/v1' },
    ],
    [
      'the shared key and a vision URL',
      {
        OPENAI_API_KEY: 'shared-key',
        OPENAI_BASE_URL: 'https://gateway.example/v1',
        OPENAI_VISION_BASE_URL: 'https://vision.example/v1',
      },
      { key: 'shared-key', base: 'https://vision.example/v1' },
    ],
    [
      'a vision key next to another gateway',
      {
        OPENAI_API_KEY: 'shared-key',
        OPENAI_BASE_URL: 'https://gateway.example/v1',
        OPENAI_VISION_API_KEY: 'vision-key',
      },
      { key: 'vision-key', base: 'https://api.openai.com/v1' },
    ],
    [
      'a vision key and a vision URL',
      {
        OPENAI_API_KEY: 'shared-key',
        OPENAI_VISION_API_KEY: 'vision-key',
        OPENAI_VISION_BASE_URL: 'https://vision.example/v1',
      },
      { key: 'vision-key', base: 'https://vision.example/v1' },
    ],
  ])('sends an essay with an image using %s', async (_label, overrides, expected) => {
    const call = await captureRequest(TASK1_WITH_IMAGE, overrides);

    expect(call.url).toBe(`${expected.base}/chat/completions`);
    expect(call.authorization).toBe(`Bearer ${expected.key}`);
    expect(call.body).toContain(IMAGE_URL);
  });

  it.each<[string, Partial<WorkerEnv>, { key: string; base: string }]>([
    [
      'the learning-content key and URL',
      {
        OPENAI_API_KEY: 'shared-key',
        OPENAI_BASE_URL: 'https://gateway.example/v1',
        OPENAI_VISION_API_KEY: 'vision-key',
        OPENAI_VISION_BASE_URL: 'https://vision.example/v1',
        LEARNING_CONTENT_API_KEY: 'learning-key',
        LEARNING_CONTENT_BASE_URL: 'https://learning.example/v1',
      },
      { key: 'learning-key', base: 'https://learning.example/v1' },
    ],
    [
      'the shared key and its gateway',
      {
        OPENAI_API_KEY: 'shared-key',
        OPENAI_BASE_URL: 'https://gateway.example/v1',
        OPENAI_VISION_API_KEY: 'vision-key',
        OPENAI_VISION_BASE_URL: 'https://vision.example/v1',
      },
      { key: 'shared-key', base: 'https://gateway.example/v1' },
    ],
  ])('sends an essay without an image using %s', async (_label, overrides, expected) => {
    const call = await captureRequest(TASK1_WITHOUT_IMAGE, overrides);

    expect(call.url).toBe(`${expected.base}/chat/completions`);
    expect(call.authorization).toBe(`Bearer ${expected.key}`);
    expect(call.body).not.toContain('image_url');
  });

  it.each<[string, Partial<WorkerEnv>, string]>([
    [
      'a learning-content key without its URL',
      {
        OPENAI_API_KEY: 'shared-key',
        OPENAI_BASE_URL: 'https://gateway.example/v1',
        LEARNING_CONTENT_API_KEY: 'learning-key',
        LEARNING_CONTENT_BASE_URL: ' ',
      },
      'LEARNING_CONTENT_BASE_URL is required',
    ],
    [
      'a learning-content URL without its key',
      {
        OPENAI_API_KEY: 'shared-key',
        LEARNING_CONTENT_API_KEY: ' ',
        LEARNING_CONTENT_BASE_URL: 'https://learning.example/v1',
      },
      'LEARNING_CONTENT_API_KEY is required',
    ],
    [
      'the DeepSeek URL without its key',
      { OPENAI_API_KEY: 'shared-key', LEARNING_CONTENT_BASE_URL: 'https://api.deepseek.com' },
      'LEARNING_CONTENT_API_KEY is required',
    ],
  ])('sends nothing for an essay without an image using %s', async (_label, overrides, message) => {
    const calls: string[] = [];
    const fetchFn: FetchFn = async (input, init) => {
      const url = input instanceof Request ? input.url : String(input);
      calls.push(`${new Headers(init?.headers).get('authorization')} -> ${url}`);
      return Response.json({ error: { message: 'rejected' } }, { status: 401 });
    };

    const error = await runRewriteOpenAi(TASK1_WITHOUT_IMAGE, overrides as WorkerEnv, { fetchFn }).catch(
      (reason: unknown) => reason,
    );

    expect(calls).toEqual([]);
    expect(String(error)).toContain(message);
  });

  it('removes the key that a provider echoes in its error', async () => {
    const fetchFn: FetchFn = async () =>
      Response.json({ error: { message: 'Invalid API key: secret-shared-key' } }, { status: 401 });

    await expect(
      runRewriteOpenAi(TASK1_WITH_IMAGE, { OPENAI_API_KEY: 'secret-shared-key' } as WorkerEnv, { fetchFn }),
    ).rejects.toThrow('401 Invalid API key: [redacted]');
  });
});
