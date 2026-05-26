import { Module } from '@nestjs/common';
import { WritingQuestionsController } from './writing-questions.controller';
import { WritingQuestionsService } from './writing-questions.service';

@Module({
  controllers: [WritingQuestionsController],
  providers: [WritingQuestionsService],
})
export class WritingQuestionsModule {}
