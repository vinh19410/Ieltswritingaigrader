import { Injectable, Inject, Logger } from '@nestjs/common';
import { Db } from 'mongodb';
import { MONGO_DB } from '../database/database.constants';
import type { LogAiUsageParams, AiUsageLogEntry } from './ai-usage-log.types';

@Injectable()
export class AiUsageLogService {
  private readonly logger = new Logger(AiUsageLogService.name);

  constructor(@Inject(MONGO_DB) private readonly db: Db) {}

  logUsage(params: LogAiUsageParams): void {
    void this.logUsageAsync(params).catch((err) => {
      this.logger.warn('Failed to insert AI usage log', err);
    });
  }

  async logUsageAsync(params: LogAiUsageParams): Promise<void> {
    const entry: AiUsageLogEntry = {
      ...params,
      error: params.error?.slice(0, 500),
      createdAt: new Date(),
    };
    await this.db.collection<AiUsageLogEntry>('ai_usage_logs').insertOne(entry);
  }
}
