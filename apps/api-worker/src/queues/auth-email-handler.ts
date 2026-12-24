import { authEmailTemplate } from '@writebuddy/domain/shared';
import type { WorkerEnv } from '../env';
import { resolveFromEmail, sendResendEmail } from '../services/resend-client';
import type { WorkerDeps } from '../types';
import { isLocalDevEnabled } from '../utils/local-dev';
import type { AuthEmailQueueMessage } from './queue-types';

/**
 * Sends a password-reset or email-verification link.
 * - Expired links are dropped: a late retry must not deliver a dead link.
 * - Transient Resend failures rethrow so the queue retries.
 * - `url` and `to` never reach the logs, except the link in local development
 *   without a Resend key, where the console is the only way to open it.
 */
export async function handleAuthEmailMessage(
  msg: AuthEmailQueueMessage,
  env: WorkerEnv,
  now: Date,
  deps?: Pick<WorkerDeps, 'fetchFn'>,
): Promise<void> {
  // An unreadable date compares false, so it is dropped as well.
  if (!(Date.parse(msg.expiresAt) > now.getTime())) {
    console.warn(`[auth-email] Dropped an expired ${msg.kind} link`);
    return;
  }

  if (isLocalDevEnabled(env) && !env.RESEND_API_KEY?.trim()) {
    console.info(`[auth-email] Local ${msg.kind} link: ${msg.url}`);
    return;
  }

  const { subject, html } = authEmailTemplate({ kind: msg.kind, name: msg.name, url: msg.url });
  const result = await sendResendEmail(
    {
      from: resolveFromEmail(env),
      to: msg.to,
      subject,
      html,
      idempotencyKey: `auth-email:${msg.sendKey}`,
    },
    env,
    deps?.fetchFn,
  );

  if (result.status === 'permanent_error') {
    console.error(
      `[auth-email] Permanent Resend failure for a ${msg.kind} link (status=${result.httpStatus}); acking`,
    );
  }
}
