import { Module } from '@nestjs/common';
import { SubscriptionModule } from '../subscription/subscription.module';
import { NotificationModule } from '../notification/notification.module';
import { WritingQuestionCrawlerModule } from '../writing-question-crawler/writing-question-crawler.module';
import { ExpireOrdersScheduler } from './expire-orders.scheduler';
import { SubscriptionLifecycleScheduler } from './subscription-lifecycle.scheduler';
import { CrawlWritingQuestionsScheduler } from './crawl-writing-questions.scheduler';

@Module({
  imports: [SubscriptionModule, NotificationModule, WritingQuestionCrawlerModule],
  providers: [ExpireOrdersScheduler, SubscriptionLifecycleScheduler, CrawlWritingQuestionsScheduler],
})
export class SchedulerModule {}
