import { Module } from '@nestjs/common';
import { ThrottleGuard } from './throttle.guard';
import { TierAwareQuotaGuard } from './tier-aware-quota.guard';
import { ThrottleConfigModule } from '../throttle-config/throttle-config.module';
import { QuotaModule } from '../quota/quota.module';

@Module({
  imports: [ThrottleConfigModule, QuotaModule],
  providers: [ThrottleGuard, TierAwareQuotaGuard],
  exports: [ThrottleGuard, TierAwareQuotaGuard],
})
export class ThrottleModule {}
