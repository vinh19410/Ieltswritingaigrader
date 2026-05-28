import { Controller, Get, Query, UseGuards, BadRequestException } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { AiUsageStatsService } from './ai-usage-stats.service';
import type { UsageStatsResponse } from '@ielts-writing-ai-grader/contracts';

@Controller('admin')
@UseGuards(AuthGuard)
export class AiUsageStatsController {
  constructor(private readonly aiUsageStatsService: AiUsageStatsService) {}

  @Get('usage-stats')
  async getUsageStats(
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('model') model?: string,
  ): Promise<UsageStatsResponse> {
    if (from && isNaN(Date.parse(from))) {
      throw new BadRequestException('Invalid "from" date format');
    }
    if (to && isNaN(Date.parse(to))) {
      throw new BadRequestException('Invalid "to" date format');
    }
    return this.aiUsageStatsService.getStats(from, to, model);
  }
}
