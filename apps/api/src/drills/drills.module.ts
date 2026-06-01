import { Module } from '@nestjs/common';
import { AiUsageLogModule } from '../ai-usage-log/ai-usage-log.module';
import { DrillsController } from './drills.controller';
import { DrillsService } from './drills.service';
import { DrillProgressService } from './drill-progress.service';
import { DrillGamificationService } from './drill-gamification.service';

@Module({
  imports: [AiUsageLogModule],
  controllers: [DrillsController],
  providers: [DrillsService, DrillProgressService, DrillGamificationService],
  exports: [DrillsService],
})
export class DrillsModule {}
