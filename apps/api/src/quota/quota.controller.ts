import { Controller, Get, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { UserId } from '../auth/user-id.decorator';
import { QuotaService } from './quota.service';

@Controller('quota')
export class QuotaController {
  constructor(private readonly quotaService: QuotaService) {}

  @Get()
  @UseGuards(AuthGuard)
  async getQuota(@UserId() userId: string) {
    const usage = await this.quotaService.getUsage(userId);
    return {
      remaining: usage.remaining,
      total: usage.total,
      resetAt: usage.resetAt.toISOString(),
    };
  }
}
