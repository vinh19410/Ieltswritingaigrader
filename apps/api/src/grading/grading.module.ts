import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { MulterModule } from '@nestjs/platform-express';
import { GradingController } from './grading.controller';
import { GradingService } from './grading.service';
import { GradingRewriteService } from './grading-rewrite.service';
import { GradingEmailService } from './grading-email.service';
import { FileExtractionService } from './file-extraction.service';
import { ReleaseReservedQuotaOnErrorFilter } from './release-reserved-quota-on-error.filter';
import { FullTestSessionService } from './pdf/full-test-session.service';
import { GradingPdfArtifactService } from './pdf/grading-pdf-artifact.service';
import { GradingPdfJobService } from './pdf/grading-pdf-job.service';
import { GradingPdfSourceService } from './pdf/grading-pdf-source.service';
import { GradingPdfStorageService } from './pdf/grading-pdf-storage.service';
import { gradingPdfConfig } from '../config/grading-pdf-config';
import { AiUsageLogModule } from '../ai-usage-log/ai-usage-log.module';
import { QuotaModule } from '../quota/quota.module';
import { ThrottleModule } from '../throttle/throttle.module';
import { NotificationModule } from '../notification/notification.module';

@Module({
  imports: [
    AiUsageLogModule,
    QuotaModule,
    ThrottleModule,
    NotificationModule,
    ConfigModule.forFeature(gradingPdfConfig),
    MulterModule.register({}),
  ],
  controllers: [GradingController],
  providers: [
    GradingService,
    GradingRewriteService,
    GradingEmailService,
    FileExtractionService,
    ReleaseReservedQuotaOnErrorFilter,
    FullTestSessionService,
    GradingPdfSourceService,
    GradingPdfStorageService,
    GradingPdfArtifactService,
    GradingPdfJobService,
  ],
  exports: [GradingService, GradingPdfArtifactService, FullTestSessionService],
})
export class GradingModule {}
