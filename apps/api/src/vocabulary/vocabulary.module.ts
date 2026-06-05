import { Module } from '@nestjs/common';
import { VocabularyController } from './vocabulary.controller';
import { VocabularyService } from './vocabulary.service';
import { AiUsageLogModule } from '../ai-usage-log/ai-usage-log.module';

@Module({
  imports: [AiUsageLogModule],
  controllers: [VocabularyController],
  providers: [VocabularyService],
})
export class VocabularyModule {}
