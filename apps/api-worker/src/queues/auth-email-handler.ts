import { authEmailTemplate } from '@writebuddy/domain/shared';
import type { WorkerEnv } from '../env';
import { sendEmail } from '../services/email-client';
import { isLocalDevRequest } from '../utils/local-dev';
import type { AuthEmailQueueMessage } from './queue-types';

/**
 * Sends a password-reset or email-verification link.
 * - Expired links are dropped: a late retry must not deliver a dead link.
 * - Transient send failures rethrow so the queue retries.
 * - `url` and `to` never reach the logs, except a loopback link in local development,
 *   where the console is the only way to open it.
 */
export async function handleAuthEmailMessage(
  msg: AuthEmailQueueMessage,
  env: WorkerEnv,
  now: Date,
): Promise<void> {
  // An unreadable date compares false, so it is dropped as well.
  if (!(Date.parse(msg.expiresAt) > now.getTime())) {
    console.warn(`[auth-email] Dropped an expired ${msg.kind} link`);
    return;
  }

  if (isLocalDevRequest(env, msg.url)) {
    console.info(`[auth-email] Local ${msg.kind} link: ${msg.url}`);
    return;
  }

  const { subject, html } = authEmailTemplate({ kind: msg.kind, url: msg.url });
  const result = await sendEmail({ to: msg.to, subject, html }, env);

  if (result.status === 'permanent_error') {
    console.error(
      `[auth-email] Permanent failure for a ${msg.kind} link (code=${result.code}); acking`,
    );
  }
}
