import { and, eq } from 'drizzle-orm';
import { HTTPException } from 'hono/http-exception';
import {
  PRICING_TIERS,
  type CreateOrderResponse,
  type OrderPeriod,
  type OrderStatus,
  type OrderStatusResponse,
} from '@writebuddy/contracts';
import {
  isD1UniqueConstraintError,
  orders,
  toUtcIso24,
  type WriteBuddyD1Db,
} from '@writebuddy/db-d1';
import type { WorkerEnv } from '../env';

const ORDER_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ORDER_TTL_MS = 15 * 60_000;
const MAX_CODE_ATTEMPTS = 5;

export function generateOrderCode(): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  let code = 'WB';
  for (let i = 0; i < 8; i++) {
    code += ORDER_CODE_ALPHABET[bytes[i]! & 31];
  }
  return code;
}

export function calculateOrderAmount(tier: 'premium', period: OrderPeriod): number {
  const tierConfig = PRICING_TIERS[tier];
  return period === 'yearly' ? tierConfig.annualPrice : tierConfig.price;
}

export function buildSepayQrUrl(orderCode: string, amount: number, env: WorkerEnv): string {
  const params = new URLSearchParams({
    bank: env.SEPAY_BANK_CODE ?? '',
    acc: env.SEPAY_ACCOUNT_NUMBER ?? '',
    amount: String(amount),
    des: orderCode,
    template: 'compact2',
  });
  return `https://qr.sepay.vn/img?${params.toString()}`;
}

export function resolveEffectiveOrderStatus(
  status: string,
  expiresAt: string,
  now: Date = new Date(),
): OrderStatus {
  if (status === 'pending') {
    const expiryTime = new Date(expiresAt).getTime();
    if (Number.isFinite(expiryTime) && expiryTime <= now.getTime()) {
      return 'expired';
    }
  }
  return status as OrderStatus;
}

export async function createPaymentOrder(
  db: WriteBuddyD1Db,
  env: WorkerEnv,
  userId: string,
  tier: 'premium',
  period: OrderPeriod,
  now: Date = new Date(),
  codeGenerator: () => string = generateOrderCode,
): Promise<CreateOrderResponse> {
  await db
    .update(orders)
    .set({ status: 'cancelled' })
    .where(and(eq(orders.userId, userId), eq(orders.status, 'pending')));

  const amount = calculateOrderAmount(tier, period);
  const createdAt = toUtcIso24(now);
  const expiresAt = toUtcIso24(new Date(now.getTime() + ORDER_TTL_MS));

  for (let attempt = 0; attempt < MAX_CODE_ATTEMPTS; attempt++) {
    const orderId = crypto.randomUUID();
    const orderCode = codeGenerator();
    try {
      await db.insert(orders).values({
        id: orderId,
        orderCode,
        userId,
        tier,
        period,
        amount,
        status: 'pending',
        expiresAt,
        completedAt: null,
        createdAt,
      });

      return {
        orderId,
        orderCode,
        qrUrl: buildSepayQrUrl(orderCode, amount, env),
        amount,
        expiresAt,
      };
    } catch (err) {
      if (isD1UniqueConstraintError(err, 'order_code') || isD1UniqueConstraintError(err)) {
        if (attempt < MAX_CODE_ATTEMPTS - 1) continue;
      }
      throw err;
    }
  }

  throw new HTTPException(500, { message: 'Failed to generate unique order code' });
}

/**
 * Pure read (0 D1 writes) order status lookup with lazy expiry calculation.
 */
export async function getPaymentOrder(
  db: WriteBuddyD1Db,
  userId: string,
  orderId: string,
  now: Date = new Date(),
): Promise<OrderStatusResponse> {
  const rows = await db
    .select({
      status: orders.status,
      expiresAt: orders.expiresAt,
      completedAt: orders.completedAt,
    })
    .from(orders)
    .where(and(eq(orders.id, orderId), eq(orders.userId, userId)))
    .limit(1);

  const row = rows[0];
  if (!row) {
    throw new HTTPException(404, { message: 'Order not found' });
  }

  const effectiveStatus = resolveEffectiveOrderStatus(row.status, row.expiresAt, now);
  return row.completedAt
    ? { status: effectiveStatus, completedAt: row.completedAt }
    : { status: effectiveStatus };
}

export async function cancelPaymentOrder(
  db: WriteBuddyD1Db,
  userId: string,
  orderId: string,
): Promise<void> {
  const updated = await db
    .update(orders)
    .set({ status: 'cancelled' })
    .where(
      and(
        eq(orders.id, orderId),
        eq(orders.userId, userId),
        eq(orders.status, 'pending'),
      ),
    )
    .returning({ id: orders.id });

  if (updated.length === 0) {
    throw new HTTPException(403, { message: 'Order not found or cannot be cancelled' });
  }
}
