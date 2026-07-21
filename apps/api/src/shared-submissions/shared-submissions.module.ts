import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DatabaseModule } from '../database/database.module';
import { SharedSubmissionsController } from './shared-submissions.controller';
import { SharedCommentThrottleGuard } from './shared-comment-throttle.guard';
import { SharedSubmissionsService } from './shared-submissions.service';

@Module({
  imports: [DatabaseModule, AuthModule],
  controllers: [SharedSubmissionsController],
  providers: [SharedSubmissionsService, SharedCommentThrottleGuard],
  exports: [SharedSubmissionsService],
})
export class SharedSubmissionsModule {}
