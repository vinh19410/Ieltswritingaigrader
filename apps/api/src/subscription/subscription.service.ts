import {
  Injectable,
  Inject,
  Logger,
} from '@nestjs/common';
import { Db } from 'mongodb';
import { MONGO_DB } from '../database/database.constants';
import type { TierId } from '@writebuddy/contracts';
import type {
  OrderPeriod,
  SubscriptionResponse,
  SubscriptionStatus,
  TransactionResponse,
} from '@writebuddy/contracts';
import { resolveEffectiveSubscriptionRecord } from './subscription-effective';

@Injectable()
export class SubscriptionService {
  private readonly logger = new Logger(SubscriptionService.name);

  constructor(@Inject(MONGO_DB) private readonly db: Db) {}

  async activate(userId: string, tier: TierId, period: OrderPeriod) {
    const subs = this.db.collection('subscriptions');
    const users = this.db.collection('users');
    const now = new Date();

    const periodDays = period === 'yearly' ? 365 : 30;
    const existing = await subs.findOne({ userId, status: 'active' });

    let startDate: Date;
    let endDate: Date;

    if (existing && existing.endDate > now) {
      startDate = existing.startDate;
      endDate = new Date(existing.endDate.getTime() + periodDays * 24 * 60 * 60 * 1000);
    } else {
      startDate = now;
      endDate = new Date(now.getTime() + periodDays * 24 * 60 * 60 * 1000);
    }

    await subs.updateOne(
      { userId },
      {
        $set: { tier, period, startDate, endDate, status: 'active', autoRenew: true, updatedAt: now },
        $setOnInsert: { userId, createdAt: now },
      },
      { upsert: true },
    );

    await users.updateOne(
      { clerkId: userId },
      { $set: { tier } },
      { upsert: true },
    );

    return { tier, period, startDate, endDate, autoRenew: true, status: 'active' as const };
  }

  async getSubscription(userId: string): Promise<SubscriptionResponse | null> {
    const sub = await this.db.collection('subscriptions').findOne({ userId });
    if (!sub) return null;
    const { effectiveTier, effectiveStatus } = resolveEffectiveSubscriptionRecord({
      tier: sub.tier,
      status: sub.status,
      endDate: sub.endDate,
    });
    return {
      tier: effectiveTier,
      period: sub.period,
      startDate: sub.startDate.toISOString(),
      endDate: sub.endDate.toISOString(),
      autoRenew: sub.autoRenew,
      status: (effectiveStatus ?? sub.status) as SubscriptionStatus,
    };
  }

  async toggleAutoRenew(userId: string, autoRenew: boolean): Promise<void> {
    const now = new Date();
    await this.db.collection('subscriptions').updateOne(
      { userId, status: 'active', endDate: { $gt: now } },
      { $set: { autoRenew, updatedAt: now } },
    );
  }

  async cancel(userId: string): Promise<void> {
    const now = new Date();
    await this.db.collection('subscriptions').updateOne(
      { userId, status: 'active', endDate: { $gt: now } },
      { $set: { status: 'cancelled', autoRenew: false, updatedAt: now } },
    );
  }

  async downgradeExpired(): Promise<number> {
    const now = new Date();
    const subs = this.db.collection('subscriptions');
    const users = this.db.collection('users');

    const expired = await subs
      .find({
        status: { $in: ['active', 'cancelled'] },
        endDate: { $lte: now },
      })
      .limit(500)
      .toArray();

    if (expired.length === 0) return 0;

    await subs.updateMany(
      { _id: { $in: expired.map((s) => s._id) } },
      { $set: { status: 'expired' } },
    );

    const userIds = expired.map((s) => s.userId);
    await users.updateMany(
      { clerkId: { $in: userIds } },
      { $set: { tier: 'free' } },
    );

    this.logger.log(`Downgraded ${expired.length} expired subscriptions`);
    return expired.length;
  }

  async reconcileTierMismatch(): Promise<number> {
    const activeSubs = await this.db
      .collection('subscriptions')
      .find({ status: 'active', endDate: { $gt: new Date() } })
      .toArray();

    let fixed = 0;
    for (const sub of activeSubs) {
      const user = await this.db.collection('users').findOne({ clerkId: sub.userId });
      if (user && user.tier !== sub.tier) {
        await this.db.collection('users').updateOne(
          { clerkId: sub.userId },
          { $set: { tier: sub.tier } },
        );
        fixed++;
      }
    }
    return fixed;
  }

  async getTransactionHistory(userId: string): Promise<TransactionResponse[]> {
    const txns = await this.db
      .collection('transactions')
      .find({ userId })
      .sort({ transactionDate: -1 })
      .limit(50)
      .toArray();

    return txns.map((t) => ({
      id: t._id.toHexString(),
      amount: t.amount,
      orderCode: t.orderCode,
      transactionDate: t.transactionDate.toISOString(),
      bankGateway: t.bankGateway,
    }));
  }
}
