// Provides `CrawlWritingQuestionsService` for both the weekly `@Cron`
// scheduler and the manual CLI command. `DatabaseModule` is `@Global` (see
// database.module.ts) so `MONGO_CLIENT` and `ConfigService` are already
// injectable app-wide; the explicit import here just documents the
// dependency and matches how `CommandsModule` imports it.

import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { CrawlWritingQuestionsService } from './crawl-writing-questions.service';

@Module({
  imports: [DatabaseModule],
  providers: [CrawlWritingQuestionsService],
  exports: [CrawlWritingQuestionsService],
})
export class WritingQuestionCrawlerModule {}
