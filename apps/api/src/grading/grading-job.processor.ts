import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { GradingService } from './grading.service';
import { GradingJobService } from './grading-job.service';
import type { GradingRequest } from '@writebuddy/contracts';

interface GradeJobData {
  jobId: string;
  request: GradingRequest;
  userId: string;
}

@Processor('grading')
export class GradingJobProcessor extends WorkerHost {
  private readonly logger = new Logger(GradingJobProcessor.name);

  constructor(
    private readonly gradingService: GradingService,
    private readonly gradingJobService: GradingJobService,
  ) {
    super();
  }

  async process(job: Job<GradeJobData>): Promise<void> {
    const { jobId, request, userId } = job.data;

    try {
      await this.gradingJobService.markProcessing(jobId);
      const result = await this.gradingService.gradeEssay(request, userId);
      await this.gradingJobService.markCompleted(jobId, result);
      this.logger.log(`Job ${jobId} completed for user ${userId}`);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Unknown error';
      await this.gradingJobService.markFailed(jobId, errorMessage);
      this.logger.error(`Job ${jobId} failed: ${errorMessage}`);
      throw err;
    }
  }
}
