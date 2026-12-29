import OpenAI from 'openai';
import type { FetchFn } from '../types';

export const OFFICIAL_OPENAI_BASE_URL = 'https://api.openai.com/v1';
const REDACTED = '[redacted]';

export interface WorkerOpenAiOptions {
  apiKey: string;
  /** Defaults to the official OpenAI endpoint. */
  baseURL?: string;
  /** Milliseconds. Defaults to the SDK timeout. */
  timeout?: number;
  /** Defaults to the SDK retry count. */
  maxRetries?: number;
  fetchFn?: FetchFn;
}

/**
 * JSON may spell a character of the key as an escape sequence (`\/`), so strings are redacted after
 * parsing. The second pass covers property names and bodies that are not JSON.
 */
function redactBody(text: string, redact: (value: string) => string): string {
  try {
    const redacted: unknown = JSON.parse(text, (_name, value: unknown) =>
      typeof value === 'string' ? redact(value) : value,
    );
    return redact(JSON.stringify(redacted));
  } catch {
    return redact(text);
  }
}

/** An error body that stalls or breaks counts as empty, so it never holds a call past the SDK timeout. */
async function readErrorBody(response: Response, signal: AbortSignal | null | undefined): Promise<string> {
  const aborted = new Promise<never>((_resolve, reject) => {
    signal?.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
  });
  return Promise.race([response.text(), aborted]).catch(() => '');
}

/**
 * Some providers echo the rejected key. The SDK copies an error response into the message, stack, body
 * and headers of the error it throws, so the key is removed before the SDK reads the response.
 * Successful responses pass through unread: reading them here would count the time the model takes to
 * write against the SDK timeout.
 */
function withoutKeyInErrors(apiKey: string, fetchFn: FetchFn): FetchFn {
  const redact = (value: string) => value.replaceAll(apiKey, REDACTED);

  return async (input, init) => {
    const response = await fetchFn(input, init);
    if (response.ok) return response;

    const text = await readErrorBody(response, init?.signal);
    const headers = new Headers();
    response.headers.forEach((value, name) => headers.append(name, redact(value)));
    // They describe the original body, not the rewritten one.
    headers.delete('content-encoding');
    headers.delete('content-length');
    return new Response(redactBody(text, redact) || null, {
      status: response.status,
      statusText: redact(response.statusText),
      headers,
    });
  };
}

/** The only place that creates an OpenAI client, so that a key echoed by a provider stays out of its errors. */
export function createWorkerOpenAi(options: WorkerOpenAiOptions): OpenAI {
  const apiKey = options.apiKey.trim();
  if (!apiKey) throw new Error('An API key is required to create the OpenAI client');

  return new OpenAI({
    apiKey,
    baseURL: options.baseURL?.trim() || OFFICIAL_OPENAI_BASE_URL,
    timeout: options.timeout,
    maxRetries: options.maxRetries,
    fetch: withoutKeyInErrors(apiKey, options.fetchFn ?? ((input, init) => fetch(input, init))),
  });
}
