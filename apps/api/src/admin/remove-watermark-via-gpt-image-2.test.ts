import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  GPT_IMAGE_2_MODEL,
  GPT_IMAGE_2_OPENAI_MAX_RETRIES,
  GPT_IMAGE_2_OPENAI_TIMEOUT_MS,
  GPT_IMAGE_2_QUALITY,
  WATERMARK_REMOVAL_PROMPT,
  createGptImage2OpenAiClient,
  removeWatermarkViaGptImage2,
  type GptImage2EditClient,
} from './remove-watermark-via-gpt-image-2';

// Minimal 1x1 PNG (valid magic)
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

describe('removeWatermarkViaGptImage2', () => {
  it('decodes b64_json from images.edit and calls gpt-image-2 with medium quality', async () => {
    const expected = Buffer.from('cleaned-pixels');
    let captured: Record<string, unknown> | undefined;
    const client: GptImage2EditClient = {
      images: {
        edit: async (body) => {
          captured = body as unknown as Record<string, unknown>;
          return { data: [{ b64_json: expected.toString('base64') }] };
        },
      },
    };

    const out = await removeWatermarkViaGptImage2(TINY_PNG, { client });

    assert.deepEqual(out, expected);
    assert.equal(captured?.model, GPT_IMAGE_2_MODEL);
    assert.equal(captured?.quality, GPT_IMAGE_2_QUALITY);
    assert.equal(captured?.size, 'auto');
    assert.equal(captured?.output_format, 'png');
    assert.equal(captured?.n, 1);
    assert.equal(captured?.prompt, WATERMARK_REMOVAL_PROMPT);
  });

  it('throws when response has no b64_json', async () => {
    const client: GptImage2EditClient = {
      images: {
        edit: async () => ({ data: [{}] }),
      },
    };

    await assert.rejects(
      () => removeWatermarkViaGptImage2(TINY_PNG, { client }),
      (err: unknown) =>
        err instanceof Error && err.message.includes('no b64_json'),
    );
  });

  it('rethrows when the OpenAI client throws', async () => {
    const client: GptImage2EditClient = {
      images: {
        edit: async () => {
          throw new Error('moderation_blocked');
        },
      },
    };

    await assert.rejects(
      () => removeWatermarkViaGptImage2(TINY_PNG, { client }),
      (err: unknown) => err instanceof Error && err.message === 'moderation_blocked',
    );
  });

  it('rejects empty buffers without calling the API', async () => {
    let called = false;
    const client: GptImage2EditClient = {
      images: {
        edit: async () => {
          called = true;
          return { data: [{ b64_json: 'YQ==' }] };
        },
      },
    };

    await assert.rejects(
      () => removeWatermarkViaGptImage2(Buffer.alloc(0), { client }),
      (err: unknown) => err instanceof Error && err.message.includes('empty'),
    );
    assert.equal(called, false);
  });
});

describe('createGptImage2OpenAiClient', () => {
  it('throws when OPENAI_API_KEY is missing', () => {
    assert.throws(
      () => createGptImage2OpenAiClient(() => undefined),
      (err: unknown) =>
        err instanceof Error && err.message.includes('OPENAI_API_KEY is required'),
    );
  });

  it('builds a client with 180s timeout and zero retries', () => {
    const client = createGptImage2OpenAiClient((key) =>
      key === 'OPENAI_API_KEY' ? 'test-key-not-real' : undefined,
    );
    // OpenAI SDK stores these on the client instance
    assert.equal((client as { timeout?: number }).timeout, GPT_IMAGE_2_OPENAI_TIMEOUT_MS);
    assert.equal((client as { maxRetries?: number }).maxRetries, GPT_IMAGE_2_OPENAI_MAX_RETRIES);
  });
});
