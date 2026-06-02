import { Module, OnModuleInit } from '@nestjs/common';
import { QuotaService } from './quota.service';
import { QuotaGuard } from './quota.guard';

@Module({
  providers: [QuotaService, QuotaGuard],
  exports: [QuotaService, QuotaGuard],
})
export class QuotaModule implements OnModuleInit {
  constructor(private readonly quotaService: QuotaService) {}

  async onModuleInit() {
    await this.quotaService.ensureIndexes();
  }
}
