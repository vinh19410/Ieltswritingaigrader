import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Injectable, Inject, Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { Db } from 'mongodb';
import { MONGO_DB } from '../../database/database.constants';
import { SubscriptionService } from '../../subscription/subscription.service';
import { NotificationService } from '../../notification/notification.service';

@Injectable()
@Processor('subscription-lifecycle')
export class SubscriptionLifecycleProcessor extends WorkerHost {
  private readonly logger = new Logger(SubscriptionLifecycleProcessor.name);

  constructor(
    @Inject(MONGO_DB) private readonly db: Db,
    private readonly subscriptionService: SubscriptionService,
    private readonly notificationService: NotificationService,
  ) {
    super();
  }

  async process(job: Job): Promise<void> {
    switch (job.name) {
      case 'check-expiry':
        return this.handleExpiry();
      case 'send-reminders':
        return this.handleReminders();
      case 'reconcile-tiers':
        return this.handleReconcile();
    }
  }

  private async handleExpiry(): Promise<void> {
    const count = await this.subscriptionService.downgradeExpired();
    if (count > 0) this.logger.log(`Downgraded ${count} expired subscriptions`);
  }

  private async handleReminders(): Promise<void> {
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
  }

  private async handleReconcile(): Promise<void> {
    const fixed = await this.subscriptionService.reconcileTierMismatch();
    if (fixed > 0) this.logger.log(`Reconciled ${fixed} tier mismatches`);
  }
}
