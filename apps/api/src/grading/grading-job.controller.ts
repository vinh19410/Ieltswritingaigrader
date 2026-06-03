import {
  Controller,
  Get,
  Param,
  UseGuards,
  NotFoundException,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthGuard } from '../auth/auth.guard';
import { UserId } from '../auth/user-id.decorator';
import { GradingJobService } from './grading-job.service';
import type { GradingJobStatus } from '@writebuddy/contracts';

@Controller('grading')
export class GradingJobController {
  constructor(private readonly gradingJobService: GradingJobService) {}

  @Get(':jobId')
  @UseGuards(AuthGuard)
  @Throttle({ default: { limit: 6, ttl: 60000 } })
  async pollJob(
    @Param('jobId') jobId: string,
    @UserId() userId: string,
  ): Promise<GradingJobStatus> {
    const job = await this.gradingJobService.getJob(jobId, userId);

    if (!job) {
      throw new NotFoundException('Job not found');
    }

    switch (job.status) {
      case 'pending':
      case 'processing':
        return { status: 'processing' };
      case 'completed':
        return { status: 'completed', result: job.result! };
      case 'failed':
        return { status: 'failed', error: 'Chấm bài thất bại, vui lòng thử lại' };
    }
  }
}
