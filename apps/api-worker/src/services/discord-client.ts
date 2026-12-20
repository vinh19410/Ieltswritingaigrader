import type { WorkerEnv } from '../env';
import type { FetchFn } from '../types';

const DISCORD_TIMEOUT_MS = 5_000;
const DISCORD_MAX_CONTENT_LENGTH = 1900;

export class DiscordTransientError extends Error {
  readonly statusCode?: number;

  constructor(message: string, statusCode?: number) {
    super(message);
    this.name = 'DiscordTransientError';
    this.statusCode = statusCode;
  }
}

export type DiscordSendResult =
  | { status: 'sent' }
  | { status: 'skipped' }
  | { status: 'permanent_error'; httpStatus: number };

/**
 * Posts a plain-text notification to Discord incoming webhook with
 * `allowed_mentions: { parse: [] }` and a 5s timeout.
 * Security: NEVER logs `DISCORD_WEBHOOK_URL` or fetch error messages that may echo the URL.
 */
export async function sendDiscordWebhook(
  content: string,
  env: WorkerEnv,
  fetchFn: FetchFn = fetch,
): Promise<DiscordSendResult> {
  const webhookUrl = env.DISCORD_WEBHOOK_URL?.trim() ?? '';
  if (webhookUrl.length === 0) {
    console.info('[discord] Notification skipped (DISCORD_WEBHOOK_URL unset)');
    return { status: 'skipped' };
  }

  let res: Response;
  try {
    res = await fetchFn(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        content: content.slice(0, DISCORD_MAX_CONTENT_LENGTH),
        allowed_mentions: { parse: [] },
      }),
      signal: AbortSignal.timeout(DISCORD_TIMEOUT_MS),
    });
  } catch (err) {
    const errName = err instanceof Error ? err.name : 'Error';
    console.error(`[discord] Notification network failure (${errName})`);
    throw new DiscordTransientError(`Discord network failure (${errName})`);
  }

  await res.body?.cancel().catch(() => undefined);

  if (res.ok) {
    return { status: 'sent' };
  }

  if (res.status === 429 || res.status >= 500) {
    console.error(`[discord] Notification transient failure (status=${res.status})`);
    throw new DiscordTransientError(`Discord transient failure (status=${res.status})`, res.status);
  }

  console.error(`[discord] Notification permanent failure (status=${res.status})`);
  return { status: 'permanent_error', httpStatus: res.status };
}
