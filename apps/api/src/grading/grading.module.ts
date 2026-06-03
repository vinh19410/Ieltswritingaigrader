import { Module, OnModuleInit } from '@nestjs/common';
import { GradingController } from './grading.controller';
import { GradingJobController } from './grading-job.controller';
import { GradingService } from './grading.service';
import { GradingJobService } from './grading-job.service';
import { GradingJobProcessor } from './grading-job.processor';
import { AiUsageLogModule } from '../ai-usage-log/ai-usage-log.module';
import { QuotaModule } from '../quota/quota.module';
import { ThrottleModule } from '../throttle/throttle.module';
import { QueueModule } from '../queue/queue.module';

@Module({
  imports: [AiUsageLogModule, QuotaModule, ThrottleModule, QueueModule],
  controllers: [GradingController, GradingJobController],
  providers: [GradingService, GradingJobService, GradingJobProcessor],
  exports: [GradingService, GradingJobService],
})
export class GradingModule implements OnModuleInit {
  constructor(private readonly gradingJobService: GradingJobService) {}

  async onModuleInit() {
    await this.gradingJobService.ensureIndexes();
  }
}
