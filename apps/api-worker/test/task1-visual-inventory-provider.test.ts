import { env } from 'cloudflare:test';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import type { WorkerEnv } from '../src/env';
import { createApp } from '../src/index';
import type { FetchFn } from '../src/types';
import { FIXED_NOW } from './fixtures';
import {
  IMAGE_URL,
  makeTask1Chat,
  PNG_BYTES,
  seedTask1Question,
  VISION_OUTPUT,
} from './task1-visual-test-helpers';
import { clearPublicTables } from './test-helpers';

interface ProviderCall {
  url: string;
  authorization: string | null;
  body: {
    model: string;
    max_completion_tokens: number;
    response_format: unknown;
    messages: Array<{ role: string; content: unknown }>;
  };
}

function setup(respond: () => Response = () => Response.json({
  choices: [{ message: { content: JSON.stringify(VISION_OUTPUT) } }],
})) {
  const calls: ProviderCall[] = [];
  const fetchFn: FetchFn = async (input, init) => {
    const url = input instanceof Request ? input.url : String(input);
    if (url === IMAGE_URL) {
      return new Response(PNG_BYTES, { headers: { 'content-type': 'image/png' } });
    }
    calls.push({
      url,
      authorization: new Headers(init?.headers).get('authorization'),
      body: JSON.parse(String(init?.body)) as ProviderCall['body'],
    });
    return respond();
  };
  const app = createApp({ completeChat: makeTask1Chat(), fetchFn, now: () => new Date(FIXED_NOW) });
  const open = (surface: string, overrides: Partial<WorkerEnv>) =>
    app.request(`/writing-questions/q_vision/${surface}`, undefined, { ...env, ...overrides } as WorkerEnv);
  return { calls, open };
}

describe('Task 1 visual inventory provider request', () => {
  let errorLog: MockInstance<typeof console.error>;

  beforeEach(async () => {
    await clearPublicTables(env.DB);
    errorLog = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each<[string, Partial<WorkerEnv>, { key: string; base: string; model: string }]>([
    [
      'only the shared key',
      { OPENAI_API_KEY: 'shared-key' },
      { key: 'shared-key', base: 'https://api.openai.com/v1', model: 'gpt-6-luna' },
    ],
    [
      'the shared key and its gateway',
      { OPENAI_API_KEY: 'shared-key', OPENAI_BASE_URL: 'https://gateway.example/v1', OPENAI_MODEL: 'shared-model' },
      { key: 'shared-key', base: 'https://gateway.example/v1', model: 'shared-model' },
    ],
    [
      'the shared key and a vision URL',
      {
        OPENAI_API_KEY: 'shared-key',
        OPENAI_BASE_URL: 'https://gateway.example/v1',
        OPENAI_VISION_BASE_URL: 'https://vision.example/v1',
        OPENAI_MODEL: 'shared-model',
        OPENAI_MODEL_TASK1: 'task1-model',
      },
      { key: 'shared-key', base: 'https://vision.example/v1', model: 'task1-model' },
    ],
    [
      'a vision key next to another gateway',
      {
        OPENAI_API_KEY: 'shared-key',
        OPENAI_BASE_URL: 'https://gateway.example/v1',
        OPENAI_VISION_API_KEY: 'vision-key',
        OPENAI_MODEL_TASK1: 'task1-model',
        OPENAI_VISION_MODEL: 'vision-model',
      },
      { key: 'vision-key', base: 'https://api.openai.com/v1', model: 'vision-model' },
    ],
    [
      'a vision key and a vision URL',
      { OPENAI_VISION_API_KEY: 'vision-key', OPENAI_VISION_BASE_URL: 'https://vision.example/v1' },
      { key: 'vision-key', base: 'https://vision.example/v1', model: 'gpt-6-luna' },
    ],
  ])('pairs key, base URL and model with %s', async (_label, overrides, expected) => {
    await seedTask1Question({ id: 'q_vision' });
    const { calls, open } = setup();

    expect((await open('writing-guide', overrides)).status).toBe(200);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({
      url: `${expected.base}/chat/completions`,
      authorization: `Bearer ${expected.key}`,
      body: {
        model: expected.model,
        max_completion_tokens: 2_000,
        response_format: { type: 'json_object' },
      },
    });
    expect(calls[0]!.body.messages[1]!.content).toContainEqual({
      type: 'image_url',
      image_url: { url: IMAGE_URL },
    });
  });

  it('logs why the provider failed without the key it echoed', async () => {
    await seedTask1Question({ id: 'q_vision' });
    const { calls, open } = setup(() =>
      Response.json({ error: { message: 'Invalid API key: secret-vision-key' } }, { status: 401 }));

    const res = await open('writing-guide', { OPENAI_VISION_API_KEY: 'secret-vision-key' });
    expect(res.status).toBe(503);
    expect(calls).toHaveLength(1);
    const logged = errorLog.mock.calls.flat().join('\n');
    expect(logged).toContain('401 Invalid API key: [redacted]');
    expect(logged).not.toContain('secret-vision-key');
  });

  it('sends a local dev image inline and keeps its inventory current', async () => {
    const key = 'writing-questions/manual/local-map.png';
    await env.R2_BUCKET!.put(key, PNG_BYTES, { httpMetadata: { contentType: 'image/png' } });
    await seedTask1Question({ id: 'q_vision', sourceImageUrl: `http://localhost:9001/media/${key}` });
    const { calls, open } = setup();
    const localEnv = {
      LOCAL_DEV_MODE: 'true',
      R2_PUBLIC_URL: 'http://localhost:9001/media',
      OPENAI_API_KEY: 'shared-key',
    };

    expect((await open('sample-essay', localEnv)).status).toBe(200);
    expect((await open('writing-guide', localEnv)).status).toBe(200);
    expect(calls).toHaveLength(1);
    expect(JSON.stringify(calls[0]!.body.messages)).toContain(
      `data:image/png;base64,${btoa(String.fromCharCode(...PNG_BYTES))}`,
    );
  });

  it('rejects a localhost image outside local dev', async () => {
    await seedTask1Question({
      id: 'q_vision',
      sourceImageUrl: 'http://localhost:9001/media/writing-questions/manual/local-map.png',
    });
    const { calls, open } = setup();

    const res = await open('writing-guide', {
      R2_PUBLIC_URL: 'http://localhost:9001/media',
      OPENAI_API_KEY: 'shared-key',
    });
    expect(res.status).toBe(503);
    expect(calls).toHaveLength(0);
  });
});
