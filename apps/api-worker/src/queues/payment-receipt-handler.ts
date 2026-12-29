import { paymentReceiptTemplate } from '@writebuddy/domain/shared';
import type { WorkerEnv } from '../env';
import { resolveUserEmail } from '../services/auth-user-directory';
import { sendEmail } from '../services/email-client';
import type { WorkerDeps } from '../types';
import type { PaymentReceiptQueueMessage } from './queue-types';

/**
 * Processes a `payment.receipt` queue message.
 * - Permanent send failure or missing email: logs and resolves cleanly (caller acks).
 * - Transient send failure: rethrows so Cloudflare Queues retries -> DLQ.
 */
export async function handlePaymentReceiptMessage(
  msg: PaymentReceiptQueueMessage,
  env: WorkerEnv,
  deps?: Pick<WorkerDeps, 'getUserEmail'>,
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

  const result = await sendEmail(
    {
      to: email,
      subject: `WriteBuddy — Xác nhận thanh toán ${msg.orderCode}`,
      html,
    },
    env,
  );

  if (result.status === 'permanent_error') {
    console.error(
      `[payment-receipt] Permanent failure for order ${msg.orderId} (code=${result.code}); acking`,
    );
  }
}
