import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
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

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' }),
    EventEmitterModule.forRoot(),
    AuthModule,
    DatabaseModule,
    AiUsageLogModule,
    GradingModule,
    WritingQuestionsModule,
    SubmissionsModule,
    UserSettingsModule,
    TrackingModule,
    OnboardingModule,
  ],
  controllers: [AppController],
})
export class AppModule {}
