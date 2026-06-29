import { Injectable, Inject, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { Db } from 'mongodb';
import { MONGO_DB } from '../database/database.constants';
import { SubscriptionService } from '../subscription/subscription.service';
import { NotificationService } from '../notification/notification.service';

@Injectable()
export class SubscriptionLifecycleScheduler {
  private readonly logger = new Logger(SubscriptionLifecycleScheduler.name);

  constructor(
    @Inject(MONGO_DB) private readonly db: Db,
    private readonly subscriptionService: SubscriptionService,
    private readonly notificationService: NotificationService,
  ) {}

  // 00:05 daily
  @Cron('5 0 * * *')
  async handleExpiry(): Promise<void> {
    try {
      const count = await this.subscriptionService.downgradeExpired();
      if (count > 0) this.logger.log(`Downgraded ${count} expired subscriptions`);
    } catch (err) {
      this.logger.error('handleExpiry failed', (err as Error).message);
    }
  }

  // 09:00 daily
  @Cron('0 9 * * *')
  async handleReminders(): Promise<void> {
    try {
      const threeDaysFromNow = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      const expiringSubs = await this.db
        .collection('subscriptions')
        .find({
          status: 'active',
          autoRenew: true,
          endDate: { $gte: new Date(), $lte: threeDaysFromNow },
          lastReminderSent: { $not: { $gte: today } },
        })
        .toArray();

      for (const sub of expiringSubs) {
        await this.notificationService.sendRenewalReminder(sub.userId, sub.endDate);
        await this.db.collection('subscriptions').updateOne(
          { _id: sub._id },
          { $set: { lastReminderSent: new Date() } },
        );
      }
      if (expiringSubs.length > 0) {
        this.logger.log(`Sent ${expiringSubs.length} renewal reminders`);
      }
    } catch (err) {
      this.logger.error('handleReminders failed', (err as Error).message);
    }
  }

  // 00:30 daily
  @Cron('30 0 * * *')
  async handleReconcile(): Promise<void> {
    try {
      const fixed = await this.subscriptionService.reconcileTierMismatch();
      if (fixed > 0) this.logger.log(`Reconciled ${fixed} tier mismatches`);
    } catch (err) {
      this.logger.error('handleReconcile failed', (err as Error).message);
    }
  }
}
