import {
  Controller,
  Post,
  Body,
  HttpCode,
  HttpStatus,
  BadRequestException,
  UseGuards,
  Req,
  Logger,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { gradingRequestSchema, type GradingSubmitResponse } from '@writebuddy/contracts';
import { AuthGuard } from '../auth/auth.guard';
import { TierAwareQuotaGuard } from '../throttle/tier-aware-quota.guard';
import { QuotaService } from '../quota/quota.service';
import { UserId } from '../auth/user-id.decorator';
import { GradingService } from './grading.service';
import { GradingJobService } from './grading-job.service';
import type { AuthenticatedRequest } from '../auth/authenticated-request.interface';

@Controller()
export class GradingController {
  private readonly logger = new Logger(GradingController.name);

  constructor(
    private readonly gradingService: GradingService,
    private readonly gradingJobService: GradingJobService,
    private readonly quotaService: QuotaService,
    @InjectQueue('grading') private readonly gradingQueue: Queue,
  ) {}

  @Post('grading')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AuthGuard, TierAwareQuotaGuard)
  async submitGrading(
    @Body() body: unknown,
    @UserId() userId: string,
    @Req() req: AuthenticatedRequest,
  ): Promise<GradingSubmitResponse> {
    const parsed = gradingRequestSchema.safeParse(body);

    if (!parsed.success) {
      await this.quotaService.releaseSlot(userId);
      throw new BadRequestException({
        ok: false,
        message: 'Invalid grading request',
        issues: parsed.error.flatten(),
      });
    }

    const throttleMode = (req as any).throttleMode ?? 'instant';

    if (throttleMode === 'queued') {
      const config = (req as any).throttleConfig;
      const cooldownMinutes = config?.cooldownMinutes ?? 3;

      try {
        const jobId = await this.gradingJobService.createJob(userId, parsed.data);
        await this.gradingQueue.add(
          'grade',
          { jobId, request: parsed.data, userId },
          { delay: cooldownMinutes * 60_000 },
        );
        return { status: 'queued', jobId, estimatedWaitMinutes: cooldownMinutes };
      } catch (err) {
        this.logger.error('Failed to queue grading job, falling back to sync', err);
        // RT-5 fallback: if queue fails, grade synchronously
        const result = await this.gradingService.gradeEssay(parsed.data, userId);
        return { status: 'completed', result };
      }
    }

    try {
      const result = await this.gradingService.gradeEssay(parsed.data, userId);
      return { status: 'completed', result };
    } catch (err) {
      await this.quotaService.releaseSlot(userId);
      throw err;
    }
  }
}
