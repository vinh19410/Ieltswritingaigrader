import { paymentReceiptTemplate } from '@writebuddy/domain/shared';
import type { WorkerEnv } from '../env';
import { resolveUserEmail } from '../services/auth-user-directory';
import { resolveFromEmail, sendResendEmail } from '../services/resend-client';
import type { WorkerDeps } from '../types';
import type { PaymentReceiptQueueMessage } from './queue-types';

/**
 * Processes a `payment.receipt` queue message.
 * - Uses `Idempotency-Key: payment-receipt:${orderId}` with Resend.
 * - Permanent 4xx (!= 429) or missing email: logs and resolves cleanly (caller acks).
 * - Transient 429 / 5xx / network errors: rethrows so Cloudflare Queues retries -> DLQ.
 */
export async function handlePaymentReceiptMessage(
  msg: PaymentReceiptQueueMessage,
  env: WorkerEnv,
  deps?: Pick<WorkerDeps, 'getUserEmail' | 'fetchFn'>,
): Promise<void> {
  const resolveEmail = deps?.getUserEmail ?? resolveUserEmail;
  const email = await resolveEmail(msg.userId, env);

  if (!email) {
    console.info(`[payment-receipt] Missing email for order ${msg.orderId}; acking`);
    return;
  }

  const html = paymentReceiptTemplate({
    amount: msg.amount,
    orderCode: msg.orderCode,
    tier: msg.tier,
    period: msg.period,
  });

  const result = await sendResendEmail(
    {
      from: resolveFromEmail(env),
      to: email,
      subject: `WriteBuddy — Xác nhận thanh toán ${msg.orderCode}`,
      html,
      idempotencyKey: `payment-receipt:${msg.orderId}`,
    },
    env,
    deps?.fetchFn,
  );

  if (result.status === 'permanent_error') {
    console.error(
      `[payment-receipt] Permanent Resend failure for order ${msg.orderId} (status=${result.httpStatus}); acking`,
    );
  }
}
