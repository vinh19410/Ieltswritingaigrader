import { Module } from '@nestjs/common';
import { WritingQuestionsController } from './writing-questions.controller';
import { WritingQuestionsService } from './writing-questions.service';
import { WritingGuideService } from './writing-guide.service';

@Module({
  controllers: [WritingQuestionsController],
  providers: [WritingQuestionsService, WritingGuideService],
})
export class WritingQuestionsModule {}
