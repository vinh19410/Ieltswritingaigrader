import { Module } from '@nestjs/common';
import { TrackingController } from './tracking.controller';
import { TrackingStatsService } from './tracking-stats.service';
import { UserSettingsModule } from '../user-settings/user-settings.module';

@Module({
  imports: [UserSettingsModule],
  controllers: [TrackingController],
  providers: [TrackingStatsService],
})
export class TrackingModule {}
