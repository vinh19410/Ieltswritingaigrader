import { Module } from '@nestjs/common';
import { GradingController } from './grading.controller';
import { GradingService } from './grading.service';
import { AiUsageLogModule } from '../ai-usage-log/ai-usage-log.module';
import { DrillsModule } from '../drills/drills.module';

@Module({
  imports: [AiUsageLogModule, DrillsModule],
  controllers: [GradingController],
  providers: [GradingService],
})
export class GradingModule {}
