import { Module } from '@nestjs/common';
import { MulterModule } from '@nestjs/platform-express';
import { GradingController } from './grading.controller';
import { GradingService } from './grading.service';
import { FileExtractionService } from './file-extraction.service';
import { ReleaseReservedQuotaOnErrorFilter } from './release-reserved-quota-on-error.filter';
import { AiUsageLogModule } from '../ai-usage-log/ai-usage-log.module';
import { QuotaModule } from '../quota/quota.module';
import { ThrottleModule } from '../throttle/throttle.module';

@Module({
  imports: [AiUsageLogModule, QuotaModule, ThrottleModule, MulterModule.register({})],
  controllers: [GradingController],
  providers: [GradingService, FileExtractionService, ReleaseReservedQuotaOnErrorFilter],
  exports: [GradingService],
})
export class GradingModule {}
