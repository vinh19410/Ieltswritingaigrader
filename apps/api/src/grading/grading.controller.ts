import {
  Controller,
  Post,
  Body,
  HttpCode,
  HttpStatus,
  BadRequestException,
  UseGuards,
} from '@nestjs/common';
import { gradingRequestSchema } from '@writebuddy/contracts';
import { AuthGuard } from '../auth/auth.guard';
import { QuotaGuard } from '../quota/quota.guard';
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
  @UseGuards(AuthGuard, QuotaGuard)
  async submitGrading(@Body() body: unknown, @UserId() userId: string) {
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
      return await this.gradingService.gradeEssay(parsed.data, userId);
    } catch (err) {
      await this.quotaService.releaseSlot(userId);
      throw err;
    }
  }
}
