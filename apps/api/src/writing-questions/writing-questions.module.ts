import { Module } from '@nestjs/common';
import { WritingQuestionsController } from './writing-questions.controller';
import { WritingQuestionsService } from './writing-questions.service';
import { WritingGuideService } from './writing-guide.service';
import { CollocationService } from './collocation.service';
import { SampleEssayService } from './sample-essay.service';
import { SampleEssayFrameworkService } from './sample-essay-framework.service';
import { LearningContentPrewarmService } from './learning-content-prewarm.service';
import { Task1VisualInventoryService } from './task1-visual-inventory.service';
import { AiUsageLogModule } from '../ai-usage-log/ai-usage-log.module';

@Module({
  imports: [AiUsageLogModule],
  controllers: [WritingQuestionsController],
  providers: [
    WritingQuestionsService,
    WritingGuideService,
    CollocationService,
    SampleEssayService,
    SampleEssayFrameworkService,
    LearningContentPrewarmService,
    Task1VisualInventoryService,
  ],
  exports: [
    SampleEssayService,
    SampleEssayFrameworkService,
    WritingQuestionsService,
    WritingGuideService,
    CollocationService,
    LearningContentPrewarmService,
    Task1VisualInventoryService,
  ],
})
export class WritingQuestionsModule {}
