import type { WorkerEnv } from '../env';

const DEFAULT_RETRY_DELAY_SECONDS = 60;
/** Five retries at this delay outlast a daily sending limit. */
const DAILY_LIMIT_RETRY_DELAY_SECONDS = 6 * 60 * 60;

/** The service takes a bare address; `Name <address>` would fail every message as invalid. */
const BARE_ADDRESS_RE = /^[^\s@<>"]+@[^\s@<>"]+$/;

/** Failures caused by the message itself: sending it again cannot succeed. */
const PERMANENT_ERROR_CODES = new Set([
  'E_VALIDATION_ERROR',
  'E_FIELD_MISSING',
  'E_TOO_MANY_RECIPIENTS',
  'E_TOO_MANY_ATTACHMENTS',
  'E_CONTENT_TOO_LARGE',
  'E_RECIPIENT_NOT_ALLOWED',
  'E_RECIPIENT_SUPPRESSED',
  'E_DELIVERY_FAILED',
]);

export class EmailTransientError extends Error {
  constructor(
    readonly code: string,
    readonly retryDelaySeconds: number,
  ) {
    super(`Email transient failure (code=${code})`);
    this.name = 'EmailTransientError';
  }
}

export interface SendEmailInput {
  to: string;
  subject: string;
  html: string;
}

export type EmailSendOutcome =
  | { status: 'sent'; messageId: string | null }
  | { status: 'skipped' }
  | { status: 'permanent_error'; code: string };

function readErrorCode(err: unknown): string {
  const code = (err as { code?: unknown } | null)?.code;
  if (typeof code === 'string' && /^E_[A-Z_]+$/.test(code)) return code;
  return err instanceof TypeError ? 'TypeError' : 'unknown';
}

function isPermanent(code: string): boolean {
  return code === 'TypeError' || code.startsWith('E_HEADER') || PERMANENT_ERROR_CODES.has(code);
}

/**
 * Sends one email through the Cloudflare Email Service binding.
 * - `EMAIL_FROM` turns sending on for an environment: without it, or without the
 *   binding, nothing is sent and the message is acked.
 * - Failures of the message itself return `permanent_error` so the caller acks.
 * - Everything else (limits, outages, domain or account setup, unknown codes) throws
 *   `EmailTransientError` so the queue retries and then keeps the message in the DLQ.
 * - Only the error code is reported: the original message can quote the recipient.
 * - The service has no idempotency key, so a redelivered message can send twice.
 */
export async function sendEmail(
  input: SendEmailInput,
  env: Pick<WorkerEnv, 'EMAIL' | 'EMAIL_FROM'>,
): Promise<EmailSendOutcome> {
  const from = env.EMAIL_FROM?.trim();
  if (!env.EMAIL || !from) {
    console.warn(`[email] Skipped email send (${env.EMAIL ? 'EMAIL_FROM' : 'EMAIL binding'} unset)`);
    return { status: 'skipped' };
  }
  if (!BARE_ADDRESS_RE.test(from)) {
    throw new EmailTransientError('invalid_email_from', DEFAULT_RETRY_DELAY_SECONDS);
  }

  try {
    const result = await env.EMAIL.send({
      from,
      to: input.to,
      subject: input.subject,
      html: input.html,
    });
    return { status: 'sent', messageId: result?.messageId ?? null };
  } catch (err) {
    const code = readErrorCode(err);
    if (isPermanent(code)) {
      console.error(`[email] Permanent send failure (code=${code})`);
      return { status: 'permanent_error', code };
    }
    throw new EmailTransientError(
      code,
      code === 'E_DAILY_LIMIT_EXCEEDED'
        ? DAILY_LIMIT_RETRY_DELAY_SECONDS
        : DEFAULT_RETRY_DELAY_SECONDS,
    );
  }
}
