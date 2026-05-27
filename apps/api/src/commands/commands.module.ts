import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { DatabaseModule } from '../database/database.module';
import { ImportWritingQuestionsCommand } from './import-writing-questions.command';
import { CrawlYoupassTask1Command } from './crawl-youpass-task1.command';
import { CrawlYoupassTask2Command } from './crawl-youpass-task2.command';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' }),
    DatabaseModule,
  ],
  providers: [ImportWritingQuestionsCommand, CrawlYoupassTask1Command, CrawlYoupassTask2Command],
})
export class CommandsModule {}
