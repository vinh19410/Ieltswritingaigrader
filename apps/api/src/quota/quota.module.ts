import { Module, OnModuleInit } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ThrottleConfigModule } from '../throttle-config/throttle-config.module';
import { QuotaService } from './quota.service';
import { QuotaGuard } from './quota.guard';
import { QuotaController } from './quota.controller';

@Module({
  imports: [AuthModule, ThrottleConfigModule],
  controllers: [QuotaController],
  providers: [QuotaService, QuotaGuard],
  exports: [QuotaService, QuotaGuard],
})
export class QuotaModule implements OnModuleInit {
  constructor(private readonly quotaService: QuotaService) {}

  async onModuleInit() {
    await this.quotaService.ensureIndexes();
  }
}
