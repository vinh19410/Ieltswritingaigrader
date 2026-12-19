import { join } from 'node:path';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';
import { AppController } from './app.controller';
import { AuthModule } from './auth/auth.module';
import { DatabaseModule } from './database/database.module';
import { GradingModule } from './grading/grading.module';
import { WritingQuestionsModule } from './writing-questions/writing-questions.module';
import { AiUsageLogModule } from './ai-usage-log/ai-usage-log.module';
import { SubmissionsModule } from './submissions/submissions.module';
import { UserSettingsModule } from './user-settings/user-settings.module';
import { TrackingModule } from './tracking/tracking.module';
import { OnboardingModule } from './onboarding/onboarding.module';
import { QuotaModule } from './quota/quota.module';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottleConfigModule } from './throttle-config/throttle-config.module';
import { LeaderboardModule } from './leaderboard/leaderboard.module';
import { PaymentModule } from './payment/payment.module';
import { SubscriptionModule } from './subscription/subscription.module';
import { NotificationModule } from './notification/notification.module';
import { SchedulerModule } from './scheduler/scheduler.module';
import { VocabularyModule } from './vocabulary/vocabulary.module';
import { EmailLeadsModule } from './email-leads/email-leads.module';
import { SharedSubmissionsModule } from './shared-submissions/shared-submissions.module';
import { FeedbackModule } from './feedback/feedback.module';
import { AdminModule } from './admin/admin.module';
import { TelemetryModule } from './telemetry/telemetry.module';

// Compiled to apps/api/dist/* — earlier path wins when keys overlap (Nest ConfigModule).
const apiEnvFilePaths = [
  join(__dirname, '..', '.env'), // apps/api/.env
  join(__dirname, '..', '..', '..', '.env'), // monorepo root .env fallback
];

export function isCronJobsEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return env.ENABLE_CRON_JOBS === 'true';
}

export function buildCronModuleImports(
  env: Record<string, string | undefined> = process.env,
) {
  return isCronJobsEnabled(env)
    ? [ScheduleModule.forRoot(), SchedulerModule]
    : [];
}

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: apiEnvFilePaths }),
    EventEmitterModule.forRoot(),
    ThrottlerModule.forRoot([
      {
        ttl: parseInt(process.env.THROTTLE_TTL ?? '60000', 10),
        limit: parseInt(process.env.THROTTLE_LIMIT ?? '60', 10),
      },
    ]),
    AuthModule,
    DatabaseModule,
    AiUsageLogModule,
    GradingModule,
    WritingQuestionsModule,
    SubmissionsModule,
    UserSettingsModule,
    TrackingModule,
    OnboardingModule,
    QuotaModule,
    ThrottleConfigModule,
    LeaderboardModule,
    PaymentModule,
    SubscriptionModule,
    NotificationModule,
    ...buildCronModuleImports(process.env),
    VocabularyModule,
    EmailLeadsModule,
    SharedSubmissionsModule,
    FeedbackModule,
    AdminModule,
    TelemetryModule,
  ],
  controllers: [AppController],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule {}
