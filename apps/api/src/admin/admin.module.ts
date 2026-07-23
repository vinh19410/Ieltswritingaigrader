import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { FeedbackModule } from '../feedback/feedback.module';
import { AdminController } from './admin.controller';

@Module({
  imports: [AuthModule, FeedbackModule],
  controllers: [AdminController],
})
export class AdminModule {}
