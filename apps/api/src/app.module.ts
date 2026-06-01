import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { AuthModule } from './auth/auth.module';
import { DatabaseModule } from './database/database.module';
import { GradingModule } from './grading/grading.module';
import { WritingQuestionsModule } from './writing-questions/writing-questions.module';
import { AiUsageLogModule } from './ai-usage-log/ai-usage-log.module';
import { SubmissionsModule } from './submissions/submissions.module';
import { DrillsModule } from './drills/drills.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' }),
    AuthModule,
    DatabaseModule,
    AiUsageLogModule,
    GradingModule,
    WritingQuestionsModule,
    SubmissionsModule,
    DrillsModule,
  ],
  controllers: [AppController],
})
export class AppModule {}
