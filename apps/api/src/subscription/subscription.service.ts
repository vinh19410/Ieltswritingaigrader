import {
  Injectable,
  Inject,
  Logger,
  OnModuleInit,
} from '@nestjs/common';
import { Db } from 'mongodb';
import { MONGO_DB } from '../database/database.constants';
import type { TierId } from '@writebuddy/contracts';
import type { OrderPeriod, SubscriptionResponse, TransactionResponse } from '@writebuddy/contracts';

@Injectable()
export class SubscriptionService implements OnModuleInit {
  private readonly logger = new Logger(SubscriptionService.name);

  constructor(@Inject(MONGO_DB) private readonly db: Db) {}

  async onModuleInit() {
    const fixed = await this.reconcileTierMismatch();
    if (fixed > 0) {
      this.logger.warn(`Reconciled ${fixed} tier mismatches on startup`);
    }
  }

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
    return {
      tier: sub.tier,
      period: sub.period,
      startDate: sub.startDate.toISOString(),
      endDate: sub.endDate.toISOString(),
      autoRenew: sub.autoRenew,
      status: sub.status,
    };
  }

  async toggleAutoRenew(userId: string, autoRenew: boolean): Promise<void> {
    await this.db.collection('subscriptions').updateOne(
      { userId, status: 'active' },
      { $set: { autoRenew, updatedAt: new Date() } },
    );
  }

  async cancel(userId: string): Promise<void> {
    await this.db.collection('subscriptions').updateOne(
      { userId, status: 'active' },
      { $set: { status: 'cancelled', autoRenew: false, updatedAt: new Date() } },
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
