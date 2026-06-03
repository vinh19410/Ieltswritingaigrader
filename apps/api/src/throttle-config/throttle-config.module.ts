import { Module } from '@nestjs/common';
import { ThrottleConfigService } from './throttle-config.service';

@Module({
  providers: [ThrottleConfigService],
  exports: [ThrottleConfigService],
})
export class ThrottleConfigModule {}
