import { Module } from '@nestjs/common';
import { GradingController } from './grading.controller';
import { GradingService } from './grading.service';
import { AiUsageLogModule } from '../ai-usage-log/ai-usage-log.module';

@Module({
  imports: [AiUsageLogModule],
  controllers: [GradingController],
  providers: [GradingService],
})
export class GradingModule {}
