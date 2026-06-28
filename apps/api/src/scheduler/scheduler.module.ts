import { Module, OnModuleInit, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { QueueModule } from '../queue/queue.module';
import { SubscriptionModule } from '../subscription/subscription.module';
import { NotificationModule } from '../notification/notification.module';
import { ExpireOrdersProcessor } from './processors/expire-orders.processor';
import { SubscriptionLifecycleProcessor } from './processors/subscription-lifecycle.processor';

@Module({
  imports: [QueueModule, SubscriptionModule, NotificationModule],
  providers: [ExpireOrdersProcessor, SubscriptionLifecycleProcessor],
})
export class SchedulerModule implements OnModuleInit {
  private readonly logger = new Logger(SchedulerModule.name);

  constructor(
    @InjectQueue('expire-orders') private readonly orderQueue: Queue,
    @InjectQueue('subscription-lifecycle') private readonly subQueue: Queue,
  ) {}

  async onModuleInit() {
    try {
      await this.setupRepeatableJobs(this.orderQueue, [
        { name: 'expire', opts: { repeat: { every: 60_000 } } },
      ]);

      await this.setupRepeatableJobs(this.subQueue, [
        { name: 'check-expiry', opts: { repeat: { pattern: '5 0 * * *' } } },
        { name: 'send-reminders', opts: { repeat: { pattern: '0 9 * * *' } } },
        { name: 'reconcile-tiers', opts: { repeat: { pattern: '30 0 * * *' } } },
      ]);

      this.logger.log('Scheduler repeatable jobs registered');
    } catch (err) {
      // Redis OOM or connection failure at startup — app continues, jobs won't run until Redis recovers
      this.logger.error('Failed to register repeatable jobs', (err as Error).message);
    }
  }

  private async setupRepeatableJobs(
    queue: Queue,
    jobs: Array<{ name: string; opts: { repeat: { every?: number; pattern?: string } } }>,
  ) {
    const existing = await queue.getRepeatableJobs();
    for (const job of existing) {
      await queue.removeRepeatableByKey(job.key);
    }
    for (const job of jobs) {
      await queue.add(job.name, {}, job.opts);
    }
  }
}
