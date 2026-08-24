import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { TelemetryController } from './telemetry.controller';
import { TelemetryService } from './telemetry.service';
import { WaitEventThrottleGuard } from './wait-event-throttle.guard';

@Module({
  imports: [AuthModule],
  controllers: [TelemetryController],
  providers: [TelemetryService, WaitEventThrottleGuard],
})
export class TelemetryModule {}
