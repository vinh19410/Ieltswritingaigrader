import { Controller, Get, Post, Body, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { OnboardingService } from './onboarding.service';
import { entryTestRequestSchema, completeOnboardingRequestSchema } from '@ielts-writing-ai-grader/contracts';
import type { Request } from 'express';

@Controller('onboarding')
@UseGuards(AuthGuard)
export class OnboardingController {
  constructor(private readonly onboardingService: OnboardingService) {}

  @Get('status')
  async getStatus(@Req() req: Request & { userId: string }) {
    return this.onboardingService.getStatus(req.userId);
  }

  @Post('complete')
  async complete(
    @Req() req: Request & { userId: string },
    @Body() body: unknown,
  ) {
    const parsed = completeOnboardingRequestSchema.parse(body);
    await this.onboardingService.completeOnboarding(req.userId, parsed);
    return { success: true };
  }

  @Post('skip')
  async skip(@Req() req: Request & { userId: string }) {
    await this.onboardingService.skipOnboarding(req.userId);
    return { success: true };
  }

  @Post('entry-test')
  async entryTest(
    @Req() req: Request & { userId: string },
    @Body() body: unknown,
  ) {
    const parsed = entryTestRequestSchema.parse(body);
    return this.onboardingService.gradeEntryTest(parsed.content, req.userId);
  }
}
