import { Controller, Get, Query, UseGuards, BadRequestException } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { AdminGuard } from '../auth/admin.guard';
import { AiUsageStatsService } from './ai-usage-stats.service';
import type { UsageStatsResponse } from '@writebuddy/contracts';

@Controller('admin')
@UseGuards(AuthGuard, AdminGuard)
export class AiUsageStatsController {
  constructor(private readonly aiUsageStatsService: AiUsageStatsService) {}

  @Get('usage-stats')
  async getUsageStats(
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('model') model?: unknown,
  ): Promise<UsageStatsResponse> {
    if (from && isNaN(Date.parse(from))) {
      throw new BadRequestException('Invalid "from" date format');
    }
    if (to && isNaN(Date.parse(to))) {
      throw new BadRequestException('Invalid "to" date format');
    }
    // Coerce to plain string only — reject objects/arrays that could reach Mongo as operators.
    const modelFilter =
      typeof model === 'string' && model.trim().length > 0 ? model.trim() : undefined;
    if (model !== undefined && model !== null && model !== '' && modelFilter === undefined) {
      throw new BadRequestException('Invalid "model" filter');
    }
    return this.aiUsageStatsService.getStats(from, to, modelFilter);
  }
}
