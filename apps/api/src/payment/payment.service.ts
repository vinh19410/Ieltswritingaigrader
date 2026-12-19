import {
  Injectable,
  Inject,
  Logger,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Db, ObjectId } from 'mongodb';
import { MONGO_DB } from '../database/database.constants';
import { PRICING_TIERS, type TierId } from '@writebuddy/contracts';
import type {
  OrderPeriod,
  OrderStatus,
  CreateOrderResponse,
  OrderStatusResponse,
} from '@writebuddy/contracts';
import type { SepayWebhookPayload } from './dto/sepay-webhook.schema';
import { PaymentEventService } from './payment-event.service';
import { SubscriptionService } from '../subscription/subscription.service';
import { NotificationService } from '../notification/notification.service';

@Injectable()
export class PaymentService {
  private readonly logger = new Logger(PaymentService.name);
  private readonly sepayBankCode: string;
  private readonly sepayAccountNumber: string;

  constructor(
    @Inject(MONGO_DB) private readonly db: Db,
    private readonly configService: ConfigService,
    private readonly eventService: PaymentEventService,
    private readonly subscriptionService: SubscriptionService,
    private readonly notificationService: NotificationService,
  ) {
    this.sepayBankCode = this.configService.get<string>('payment.sepay.bankCode', '');
    this.sepayAccountNumber = this.configService.get<string>('payment.sepay.accountNumber', '');
  }

  async createOrder(userId: string, tier: TierId, period: OrderPeriod): Promise<CreateOrderResponse> {
    const orders = this.db.collection('orders');

    await orders.updateMany(
      { userId, status: 'pending' },
      { $set: { status: 'cancelled' } },
    );

    const orderCode = this.generateOrderCode();
    const amount = this.calculateAmount(tier, period);
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

    const order = {
      userId,
      tier,
      period,
      amount,
      orderCode,
      status: 'pending' as const,
      createdAt: new Date(),
      expiresAt,
    };

    const result = await orders.insertOne(order);
    const qrUrl = this.buildQrUrl(orderCode, amount);

    this.logger.log(`Order created: ${orderCode} for user ${userId}`);

    return {
      orderId: result.insertedId.toHexString(),
      orderCode,
      qrUrl,
      amount,
      expiresAt: expiresAt.toISOString(),
    };
  }

  async getOrder(userId: string, orderId: string): Promise<OrderStatusResponse> {
    const order = await this.db.collection('orders').findOne({
      _id: new ObjectId(orderId),
      userId,
    });

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    return {
      status: this.resolveEffectiveOrderStatus({
        status: order.status,
        expiresAt: order.expiresAt,
      }),
      completedAt: order.completedAt?.toISOString(),
    };
  }

  async getOrderStatus(orderId: string): Promise<string> {
    const order = await this.db.collection('orders').findOne({
      _id: new ObjectId(orderId),
    });
    if (!order) return 'expired';
    return this.resolveEffectiveOrderStatus({
      status: order.status,
      expiresAt: order.expiresAt,
    });
  }

  private resolveEffectiveOrderStatus(
    order: { status?: unknown; expiresAt?: unknown },
    now: Date = new Date(),
  ): OrderStatus {
    const status = typeof order.status === 'string' ? order.status : 'expired';
    if (status === 'pending') {
      const expiresAt =
        order.expiresAt instanceof Date
          ? order.expiresAt
          : typeof order.expiresAt === 'string'
            ? new Date(order.expiresAt)
            : null;
      if (
        expiresAt !== null &&
        Number.isFinite(expiresAt.getTime()) &&
        expiresAt.getTime() <= now.getTime()
      ) {
        return 'expired';
      }
    }
    return status as OrderStatus;
  }

  async cancelOrder(userId: string, orderId: string): Promise<void> {
    const result = await this.db.collection('orders').updateOne(
      { _id: new ObjectId(orderId), userId, status: 'pending' },
      { $set: { status: 'cancelled' } },
    );

    if (result.matchedCount === 0) {
      throw new ForbiddenException('Order not found or cannot be cancelled');
    }
  }

  async handleWebhook(payload: SepayWebhookPayload): Promise<{ success: boolean }> {
    if (payload.transferType !== 'in') return { success: true };

    const txns = this.db.collection('transactions');
    try {
      await txns.insertOne({
        sepayId: payload.id,
        amount: payload.transferAmount,
        bankGateway: payload.gateway,
        referenceCode: payload.referenceCode,
        transactionDate: new Date(payload.transactionDate),
        createdAt: new Date(),
      });
    } catch (err: any) {
      if (err.code === 11000) return { success: true };
      throw err;
    }

    const orderCode = this.extractOrderCode(payload.content);
    if (!orderCode) return { success: true };

    const orders = this.db.collection('orders');
    const order = await orders.findOneAndUpdate(
      { orderCode, status: 'pending', amount: { $lte: payload.transferAmount } },
      { $set: { status: 'completed', completedAt: new Date() } },
      { returnDocument: 'after' },
    );

    if (!order) return { success: true };

    await txns.updateOne(
      { sepayId: payload.id },
      { $set: { userId: order.userId, orderId: order._id, orderCode } },
    );

    await this.subscriptionService.activate(order.userId, order.tier, order.period);

    await this.eventService.publishOrderCompleted(
      order._id.toHexString(),
      order.userId,
    );

    this.notificationService.sendPaymentReceipt(order.userId, {
      amount: order.amount,
      orderCode,
      tier: order.tier,
      period: order.period,
    }).catch(() => {});

    this.logger.log(`Payment confirmed for order ${orderCode}`);

    return { success: true };
  }

  extractOrderCode(content: string): string | null {
    const normalized = content.toUpperCase().replace(/[^A-Z0-9]/g, '');
    const match = normalized.match(/WB[A-HJ-NP-Z2-9]{8}/);
    return match ? match[0] : null;
  }

  private generateOrderCode(): string {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = 'WB';
    for (let i = 0; i < 8; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    return code;
  }

  private buildQrUrl(orderCode: string, amount: number): string {
    const params = new URLSearchParams({
      bank: this.sepayBankCode,
      acc: this.sepayAccountNumber,
      amount: amount.toString(),
      des: orderCode,
      template: 'compact2',
    });
    return `https://qr.sepay.vn/img?${params.toString()}`;
  }

  private calculateAmount(tier: TierId, period: OrderPeriod): number {
    const tierConfig = PRICING_TIERS[tier];
    if (period === 'yearly' && 'annualPrice' in tierConfig) {
      return tierConfig.annualPrice as number;
    }
    return tierConfig.price;
  }
}
