import type { WorkerEnv } from '../env';
import type { FetchFn } from '../types';

const RESEND_EMAILS_URL = 'https://api.resend.com/emails';
const RESEND_TIMEOUT_MS = 10_000;
const DEFAULT_FROM_EMAIL = 'noreply@writebuddy.io.vn';

export function resolveFromEmail(env: Pick<WorkerEnv, 'RESEND_FROM_EMAIL'>): string {
  return env.RESEND_FROM_EMAIL?.trim() || DEFAULT_FROM_EMAIL;
}

export class ResendTransientError extends Error {
  readonly statusCode?: number;

  constructor(message: string, statusCode?: number) {
    super(message);
    this.name = 'ResendTransientError';
    this.statusCode = statusCode;
  }
}

export interface SendResendEmailInput {
  from: string;
  to: string;
  subject: string;
  html: string;
  idempotencyKey: string;
}

export type ResendSendResult =
  | { status: 'sent'; messageId: string | null }
  | { status: 'skipped' }
  | { status: 'permanent_error'; httpStatus: number };

/**
 * Calls Resend REST API with `Idempotency-Key`.
 * - Missing key or permanent 4xx (!= 429): returns non-throwing result for ack.
 * - Transient 429 / 5xx / network timeout: throws `ResendTransientError` for Queue retry -> DLQ.
 */
export async function sendResendEmail(
  input: SendResendEmailInput,
  env: WorkerEnv,
  fetchFn: FetchFn = fetch,
): Promise<ResendSendResult> {
  const apiKey = env.RESEND_API_KEY?.trim() ?? '';
  if (apiKey.length === 0) {
    console.warn('[resend] Skipped email send (RESEND_API_KEY unset)');
    return { status: 'skipped' };
  }

  let res: Response;
  try {
    res = await fetchFn(RESEND_EMAILS_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': input.idempotencyKey,
      },
      body: JSON.stringify({
        from: input.from,
        to: input.to,
        subject: input.subject,
        html: input.html,
      }),
      signal: AbortSignal.timeout(RESEND_TIMEOUT_MS),
    });
  } catch (err) {
    const errName = err instanceof Error ? err.name : 'Error';
    throw new ResendTransientError(`Resend network failure (${errName})`);
  }

  if (res.ok) {
    let messageId: string | null = null;
    try {
      const body = (await res.json()) as { id?: unknown };
      if (typeof body?.id === 'string') messageId = body.id;
    } catch {
      // Body already read or non-JSON 2xx response.
    }
    return { status: 'sent', messageId };
  }

  await res.body?.cancel().catch(() => undefined);

  if (res.status === 429 || res.status >= 500) {
    throw new ResendTransientError(`Resend transient failure (status=${res.status})`, res.status);
  }

  console.error(`[resend] Permanent client error (status=${res.status})`);
  return { status: 'permanent_error', httpStatus: res.status };
}
