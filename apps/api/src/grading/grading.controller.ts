import {
  Controller,
  Post,
  Body,
  HttpCode,
  HttpStatus,
  BadRequestException,
  UseGuards,
} from '@nestjs/common';
import { gradingRequestSchema, type GradingSubmitResponse } from '@writebuddy/contracts';
import { AuthGuard } from '../auth/auth.guard';
import { TierAwareQuotaGuard } from '../throttle/tier-aware-quota.guard';
import { QuotaService } from '../quota/quota.service';
import { UserId } from '../auth/user-id.decorator';
import { GradingService } from './grading.service';

@Controller()
export class GradingController {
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

    try {
      const result = await this.gradingService.gradeEssay(parsed.data, userId);
      return { status: 'completed', result };
    } catch (err) {
      await this.quotaService.releaseSlot(userId);
      throw err;
    }
  }
}
