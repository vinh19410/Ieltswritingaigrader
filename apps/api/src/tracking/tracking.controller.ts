import { Controller, Get, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { UserId } from '../auth/user-id.decorator';
import { TrackingStatsService } from './tracking-stats.service';

@Controller('tracking')
@UseGuards(AuthGuard)
export class TrackingController {
  constructor(private readonly trackingStatsService: TrackingStatsService) {}

  @Get('progress')
  getProgress(@UserId() userId: string) {
    return this.trackingStatsService.getProgress(userId);
  }
}
