import type OpenAI from 'openai';
import { APIError } from 'openai';
import { describe, expect, it } from 'vitest';
import { createWorkerOpenAi } from '../src/utils/openai-client';
import { dumpError } from './openai-error-dump';

// Contains a slash, which JSON may write as "\/", and is as long as a real key.
const API_KEY = 'sk-test/0123456789abcdefghijklmnopqrstuvwxyz0123456789';

async function callProvider(respond: (attempt: number) => Response, maxRetries = 0) {
  let attempts = 0;
  const client = createWorkerOpenAi({
    apiKey: ` ${API_KEY}\n`,
    baseURL: 'https://gateway.example/v1',
    maxRetries,
    fetchFn: async () => respond((attempts += 1)),
  });
  const result: unknown = await client.chat.completions
    .create({ model: 'm', messages: [] })
    .catch((error: unknown) => error);
  return { result, attempts };
}

describe('createWorkerOpenAi', () => {
  it.each<[string, () => Response, string]>([
    [
      'a JSON message',
      () => Response.json({ error: { message: `Invalid API key: ${API_KEY}` } }, { status: 401 }),
      '401 Invalid API key: [redacted]',
    ],
    [
      'a JSON message that escapes the slash',
      () =>
        new Response(`{"error":{"message":"Invalid API key: ${API_KEY.replace('/', '\\/')}"}}`, { status: 401 }),
      '401 Invalid API key: [redacted]',
    ],
    [
      'a JSON property name',
      () => Response.json({ error: { rejected: { [API_KEY]: true } } }, { status: 401 }),
      '401 {"rejected":{"[redacted]":true}}',
    ],
    [
      'plain text',
      () => new Response(`Invalid API key: ${API_KEY}`, { status: 401 }),
      '401 Invalid API key: [redacted]',
    ],
    [
      'a header',
      () => new Response('Unauthorized', { status: 401, headers: { 'x-rejected-key': API_KEY } }),
      '401 Unauthorized',
    ],
  ])('keeps the key out of the whole error when the provider echoes it in %s', async (_label, respond, message) => {
    const { result } = await callProvider(respond);

    expect(result).toBeInstanceOf(APIError);
    expect((result as APIError).message).toBe(message);
    expect(dumpError(result)).not.toContain(API_KEY);
  });

  it('keeps the status and drops the original response when the error body cannot be read', async () => {
    const { result } = await callProvider(() => {
      const body = new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode(`Invalid API key: ${API_KEY}`));
          controller.error(new Error(`connection lost for ${API_KEY}`));
        },
      });
      return new Response(body, { status: 401 });
    });

    expect((result as APIError).message).toBe('401 status code (no body)');
    expect(dumpError(result)).not.toContain(API_KEY);
  });

  it('retries a failing provider as often as the caller asked', async () => {
    const completion = { choices: [{ message: { content: 'ok' } }] };
    const { result, attempts } = await callProvider(
      (attempt) =>
        attempt < 3
          ? new Response('busy', { status: 503, headers: { 'retry-after-ms': '1' } })
          : Response.json(completion),
      2,
    );

    expect(attempts).toBe(3);
    expect(result).toMatchObject(completion);
  });

  it('gives up on a stalled error body at the timeout and retries', async () => {
    let attempts = 0;
    const client = createWorkerOpenAi({
      apiKey: API_KEY,
      timeout: 50,
      maxRetries: 1,
      // This body never ends and does not react to the abort signal.
      fetchFn: async () => {
        attempts += 1;
        return new Response(new ReadableStream(), { status: 503, headers: { 'retry-after-ms': '1' } });
      },
    });

    await expect(client.chat.completions.create({ model: 'm', messages: [] })).rejects.toMatchObject({
      status: 503,
      message: '503 status code (no body)',
    });
    expect(attempts).toBe(2);
  });

  it('keeps the headers that the SDK acts on', async () => {
    const { result, attempts } = await callProvider(
      () => new Response('busy', { status: 503, headers: { 'x-should-retry': 'false', 'x-request-id': 'req_1' } }),
      2,
    );

    expect(attempts).toBe(1);
    expect(result).toMatchObject({ status: 503, requestID: 'req_1' });
  });

  it('uses the timeout of the caller', () => {
    expect(createWorkerOpenAi({ apiKey: API_KEY, timeout: 25_000 }).timeout).toBe(25_000);
  });

  it('hands over a successful response without reading it', async () => {
    const original = Response.json({ choices: [] });
    const client: OpenAI = createWorkerOpenAi({ apiKey: API_KEY, fetchFn: async () => original });

    const received = await client.chat.completions.create({ model: 'm', messages: [] }).asResponse();

    expect(received).toBe(original);
    expect(received.bodyUsed).toBe(false);
  });

  it('does not expose a full-length key when a successful response is not the JSON it claims to be', async () => {
    const { result } = await callProvider(
      () => new Response(`Invalid API key: ${API_KEY}`, { headers: { 'content-type': 'application/json' } }),
    );

    expect(result).toBeInstanceOf(SyntaxError);
    expect(dumpError(result)).not.toContain(API_KEY);
  });

  it('refuses a blank key', () => {
    expect(() => createWorkerOpenAi({ apiKey: ' \n' })).toThrow('An API key is required');
  });
});
