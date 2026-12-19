import { Controller, Get, UseGuards, Inject } from '@nestjs/common';
import { Db } from 'mongodb';
import { MONGO_DB } from '../database/database.constants';
import { AuthGuard } from '../auth/auth.guard';
import { UserId } from '../auth/user-id.decorator';
import { QuotaService } from './quota.service';
import { ThrottleConfigService } from '../throttle-config/throttle-config.service';
import { resolveEffectiveSubscriptionRecord } from '../subscription/subscription-effective';

@Controller('quota')
export class QuotaController {
  constructor(
    private readonly quotaService: QuotaService,
    private readonly throttleConfigService: ThrottleConfigService,
    @Inject(MONGO_DB) private readonly db: Db,
  ) {}

  @Get()
  @UseGuards(AuthGuard)
  async getQuota(@UserId() userId: string) {
    const sub = await this.db.collection('subscriptions').findOne({ userId });
    let tier: string;
    if (sub) {
      tier = resolveEffectiveSubscriptionRecord({
        tier: sub.tier,
        status: sub.status,
        endDate: sub.endDate,
      }).effectiveTier;
    } else {
      const user = await this.db.collection('users').findOne({ clerkId: userId });
      tier = (user?.tier as string) ?? 'free';
    }

    if (tier === 'premium' || tier === 'student') {
      const config = await this.throttleConfigService.getConfig();
      const dateKey = new Date().toISOString().slice(0, 10);
      const doc = await this.db.collection('user_daily_quotas').findOne({ userId, date: dateKey });
      const used = (doc?.count as number) ?? 0;
      const resetAt = new Date(`${dateKey}T00:00:00.000Z`);
      resetAt.setUTCDate(resetAt.getUTCDate() + 1);
      return {
        remaining: Math.max(0, config.dailySoftCap - used),
        total: config.dailySoftCap,
        resetAt: resetAt.toISOString(),
      };
    }

    const usage = await this.quotaService.getUsage(userId);
    return {
      remaining: usage.remaining,
      total: usage.total,
      resetAt: usage.resetAt.toISOString(),
    };
  }
}
