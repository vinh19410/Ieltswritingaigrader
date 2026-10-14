import { Module } from '@nestjs/common';
import { SubscriptionModule } from '../subscription/subscription.module';
import { NotificationModule } from '../notification/notification.module';
import { ExpireOrdersScheduler } from './expire-orders.scheduler';
import { SubscriptionLifecycleScheduler } from './subscription-lifecycle.scheduler';

@Module({
  imports: [SubscriptionModule, NotificationModule],
  providers: [ExpireOrdersScheduler, SubscriptionLifecycleScheduler],
})
export class SchedulerModule {}
