import { toUtcIso24 } from '@writebuddy/db-d1';
import type { WorkerEnv } from '../env';
import type { OpsAlertQueueMessage } from '../queues/queue-types';

const VN_LOCAL_DATETIME_RE =
  /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?$/;

const HAS_EXPLICIT_TZ_RE = /(?:Z|[+-]\d{2}:?\d{2})$/i;

const ORDER_CODE_RE = /WB[A-HJ-NP-Z2-9]{8}/;

/**
 * Extracts a canonical `WB` + 8-char order code from bank transfer content.
 */
export function extractOrderCode(content: string): string | null {
  const normalized = content.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const match = normalized.match(ORDER_CODE_RE);
  return match ? match[0] : null;
}

function safeToUtcIso24(parsed: Date, fallbackNow: Date): string {
  if (Number.isNaN(parsed.getTime())) {
    return toUtcIso24(fallbackNow);
  }
  try {
    return toUtcIso24(parsed);
  } catch {
    return toUtcIso24(fallbackNow);
  }
}

/**
 * Normalizes SePay `transactionDate` (typically Vietnam UTC+7 `"YYYY-MM-DD HH:mm:ss"`)
 * into a canonical 24-char UTC ISO-8601 string (`...sssZ`) satisfying D1 CHECK constraints.
 */
export function parseSepayTransactionDateToUtc24(
  raw: string,
  fallbackNow: Date = new Date(),
): string {
  const trimmed = typeof raw === 'string' ? raw.trim() : '';
  if (trimmed.length === 0) {
    return toUtcIso24(fallbackNow);
  }

  const vnMatch = trimmed.match(VN_LOCAL_DATETIME_RE);
  if (vnMatch) {
    const [, year, month, day, hour, minute, second, frac] = vnMatch;
    const ms = (frac ?? '000').padEnd(3, '0');
    const parsed = new Date(`${year}-${month}-${day}T${hour}:${minute}:${second}.${ms}+07:00`);
    return safeToUtcIso24(parsed, fallbackNow);
  }

  if (HAS_EXPLICIT_TZ_RE.test(trimmed)) {
    return safeToUtcIso24(new Date(trimmed), fallbackNow);
  }

  return toUtcIso24(fallbackNow);
}

/**
 * Constant-time SHA-256 comparison of `Authorization` header against `Apikey ${key}`.
 * Fails closed when `configuredKey` is missing or empty.
 */
export async function verifySepayApiKey(
  authHeader: string | undefined,
  configuredKey: string | undefined,
): Promise<boolean> {
  const trimmedKey = configuredKey?.trim() ?? '';
  if (trimmedKey.length === 0) return false;

  const encoder = new TextEncoder();
  const [expectedDigest, receivedDigest] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(`Apikey ${trimmedKey}`)),
    crypto.subtle.digest('SHA-256', encoder.encode(typeof authHeader === 'string' ? authHeader : '')),
  ]);

  const subtle = crypto.subtle as SubtleCrypto & {
    timingSafeEqual(a: BufferSource, b: BufferSource): boolean;
  };
  return subtle.timingSafeEqual(expectedDigest, receivedDigest);
}

export async function enqueueOpsAlert(
  env: WorkerEnv,
  alert: Omit<OpsAlertQueueMessage, 'type'>,
): Promise<void> {
  console.warn(`[sepay-ops:${alert.level}] ${alert.title}: ${alert.details}`);
  if (!env.EVENTS_QUEUE) return;
  try {
    await env.EVENTS_QUEUE.send({ type: 'ops.alert', ...alert });
  } catch (err) {
    console.warn(
      '[sepay-ops] Failed to enqueue ops.alert:',
      err instanceof Error ? err.message : String(err),
    );
  }
}
