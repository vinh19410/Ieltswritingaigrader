import { Module } from '@nestjs/common';
import { WritingQuestionsController } from './writing-questions.controller';
import { WritingQuestionsService } from './writing-questions.service';
import { WritingGuideService } from './writing-guide.service';
import { CollocationService } from './collocation.service';
import { AiUsageLogModule } from '../ai-usage-log/ai-usage-log.module';

@Module({
  imports: [AiUsageLogModule],
  controllers: [WritingQuestionsController],
  providers: [WritingQuestionsService, WritingGuideService, CollocationService],
})
export class WritingQuestionsModule {}
