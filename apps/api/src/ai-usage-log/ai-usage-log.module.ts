import { Module } from '@nestjs/common';
import { AiUsageLogService } from './ai-usage-log.service';
import { AiUsageStatsService } from './ai-usage-stats.service';
import { AiUsageStatsController } from './ai-usage-stats.controller';

@Module({
  controllers: [AiUsageStatsController],
  providers: [AiUsageLogService, AiUsageStatsService],
  exports: [AiUsageLogService],
})
export class AiUsageLogModule {}
