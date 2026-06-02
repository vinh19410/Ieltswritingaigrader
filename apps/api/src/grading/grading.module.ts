import { Module } from '@nestjs/common';
import { GradingController } from './grading.controller';
import { GradingService } from './grading.service';
import { AiUsageLogModule } from '../ai-usage-log/ai-usage-log.module';
import { QuotaModule } from '../quota/quota.module';

@Module({
  imports: [AiUsageLogModule, QuotaModule],
  controllers: [GradingController],
  providers: [GradingService],
})
export class GradingModule {}
