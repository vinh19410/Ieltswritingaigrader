import { join } from 'node:path';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { DatabaseModule } from '../database/database.module';
import { ImportWritingQuestionsCommand } from './import-writing-questions.command';
import { CrawlYoupassTask1Command } from './crawl-youpass-task1.command';
import { CrawlYoupassTask2Command } from './crawl-youpass-task2.command';
import { PrewarmSampleEssayFrameworkCommand } from './prewarm-sample-essay-framework.command';
import { PrewarmWritingGuideCommand } from './prewarm-writing-guide.command';
import { PrewarmLearningContentCommand } from './prewarm-learning-content.command';
import { CrawlWritingQuestionsCommand } from './crawl-writing-questions.command';
import { WritingQuestionsModule } from '../writing-questions/writing-questions.module';
import { WritingQuestionCrawlerModule } from '../writing-question-crawler/writing-question-crawler.module';

const apiEnvFilePaths = [
  join(__dirname, '..', '..', '.env'), // apps/api/.env (compiled under dist/commands)
  join(__dirname, '..', '..', '..', '..', '.env'), // monorepo root .env fallback
];

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: apiEnvFilePaths }),
    DatabaseModule,
    WritingQuestionsModule,
    WritingQuestionCrawlerModule,
  ],
  providers: [
    ImportWritingQuestionsCommand,
    CrawlYoupassTask1Command,
    CrawlYoupassTask2Command,
    PrewarmSampleEssayFrameworkCommand,
    PrewarmWritingGuideCommand,
    PrewarmLearningContentCommand,
    CrawlWritingQuestionsCommand,
  ],
})
export class CommandsModule {}
