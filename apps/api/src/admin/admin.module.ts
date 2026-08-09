import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { FeedbackModule } from '../feedback/feedback.module';
import { WritingQuestionCrawlerModule } from '../writing-question-crawler/writing-question-crawler.module';
import { AdminController } from './admin.controller';
import { AdminUsersService } from './admin-users.service';
import { AdminWritingQuestionsController } from './admin-writing-questions.controller';
import { AdminWritingQuestionsService } from './admin-writing-questions.service';

@Module({
  imports: [AuthModule, FeedbackModule, WritingQuestionCrawlerModule],
  controllers: [AdminController, AdminWritingQuestionsController],
  providers: [AdminUsersService, AdminWritingQuestionsService],
})
export class AdminModule {}
