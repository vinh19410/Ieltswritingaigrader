import { createClerkClient } from '@clerk/backend';
import { paymentReceiptTemplate } from '@writebuddy/domain/shared';
import type { WorkerEnv } from '../env';
import { sendResendEmail } from '../services/resend-client';
import type { WorkerDeps } from '../types';
import type { PaymentReceiptQueueMessage } from './queue-types';

const DEFAULT_FROM_EMAIL = 'noreply@writebuddy.vn';

export async function resolveClerkEmailDefault(
  userId: string,
  env: WorkerEnv,
): Promise<string | null> {
  const secretKey = env.CLERK_SECRET_KEY?.trim() ?? '';
  if (secretKey.length === 0) {
    console.warn('[payment-receipt] CLERK_SECRET_KEY unset; cannot resolve user email');
    return null;
  }

  const clerk = createClerkClient({ secretKey });
  try {
    const user = await clerk.users.getUser(userId);
    const primary = user.emailAddresses?.find((e) => e.id === user.primaryEmailAddressId);
    return primary?.emailAddress ?? user.emailAddresses?.[0]?.emailAddress ?? null;
  } catch (err) {
    const status =
      typeof err === 'object' && err !== null && 'status' in err
        ? (err as { status?: unknown }).status
        : undefined;
    if (status === 404) {
      console.warn(`[payment-receipt] Clerk user not found (${userId}); acking`);
      return null;
    }
    throw err;
  }
}

/**
 * Processes a `payment.receipt` queue message.
 * - Uses `Idempotency-Key: payment-receipt:${orderId}` with Resend.
 * - Permanent 4xx (!= 429) or missing email: logs and resolves cleanly (caller acks).
 * - Transient 429 / 5xx / network errors: rethrows so Cloudflare Queues retries -> DLQ.
 */
export async function handlePaymentReceiptMessage(
  msg: PaymentReceiptQueueMessage,
  env: WorkerEnv,
  deps?: Pick<WorkerDeps, 'getClerkUserEmail' | 'fetchFn'>,
): Promise<void> {
  const resolveEmail = deps?.getClerkUserEmail ?? resolveClerkEmailDefault;
  const email = await resolveEmail(msg.userId, env);

  if (!email) {
    console.info(`[payment-receipt] Missing email for order ${msg.orderId}; acking`);
    return;
  }

  const from = env.RESEND_FROM_EMAIL?.trim() || DEFAULT_FROM_EMAIL;
  const html = paymentReceiptTemplate({
    amount: msg.amount,
    orderCode: msg.orderCode,
    tier: msg.tier,
    period: msg.period,
  });

  const result = await sendResendEmail(
    {
      from,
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
