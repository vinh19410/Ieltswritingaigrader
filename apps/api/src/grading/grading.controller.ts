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
import {
  fullTestGradingRequestSchema,
  gradingRequestSchema,
  type FullTestGradingSubmitResponse,
  type GradingSubmitResponse,
} from '@writebuddy/contracts';
import { AuthGuard } from '../auth/auth.guard';
import { TierAwareQuotaGuard } from '../throttle/tier-aware-quota.guard';
import { QuotaService } from '../quota/quota.service';
import { QuotaCost } from '../quota/quota-cost.decorator';
import { UserId } from '../auth/user-id.decorator';
import type { AuthenticatedRequest } from '../auth/authenticated-request.interface';
import { GradingService } from './grading.service';

@Controller()
export class GradingController {
  private readonly logger = new Logger(GradingController.name);

  constructor(
    private readonly gradingService: GradingService,
    private readonly quotaService: QuotaService,
  ) {}

  @Post('grading')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AuthGuard, TierAwareQuotaGuard)
  async submitGrading(
    @Body() body: unknown,
    @UserId() userId: string,
    @Req() request: AuthenticatedRequest,
  ): Promise<GradingSubmitResponse> {
    const parsed = gradingRequestSchema.safeParse(body);

    if (!parsed.success) {
      await this.releaseReservedQuota(request);
      throw new BadRequestException({
        ok: false,
        message: 'Invalid grading request',
        issues: parsed.error.flatten(),
      });
    }

    try {
      const result = await this.gradingService.gradeEssay(parsed.data, userId);
      return { status: 'completed', result };
    } catch (err) {
      await this.releaseReservedQuota(request);
      throw err;
    }
  }

  @Post('grading/full-test')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AuthGuard, TierAwareQuotaGuard)
  @QuotaCost(2)
  async submitFullTestGrading(
    @Body() body: unknown,
    @UserId() userId: string,
    @Req() request: AuthenticatedRequest,
  ): Promise<FullTestGradingSubmitResponse> {
    const parsed = fullTestGradingRequestSchema.safeParse(body);

    if (!parsed.success) {
      await this.releaseReservedQuota(request);
      throw new BadRequestException({
        ok: false,
        message: 'Invalid full test grading request',
        issues: parsed.error.flatten(),
      });
    }

    let task1Result;
    try {
      task1Result = await this.gradingService.gradeEssay({ essay: parsed.data.essays.task1 }, userId);
    } catch (err) {
      await this.releaseReservedQuota(request);
      throw err;
    }

    try {
      const task2Result = await this.gradingService.gradeEssay({ essay: parsed.data.essays.task2 }, userId);
      return { status: 'completed', task1Result, task2Result };
    } catch (err) {
      this.logger.warn(`Full test Task 2 grading failed for user ${userId}`, err);
      return {
        status: 'partial',
        task1Result,
        task2Error: 'Task 2 grading failed. Please retry Task 2 from the results screen.',
      };
    }
  }

  private async releaseReservedQuota(request: AuthenticatedRequest): Promise<void> {
    const reservation = request.quotaReservation;
    if (!reservation) return;

    await this.quotaService.releaseSlots(request.userId, reservation.cost, reservation.dateKey);
    request.quotaReservation = undefined;
  }
}
