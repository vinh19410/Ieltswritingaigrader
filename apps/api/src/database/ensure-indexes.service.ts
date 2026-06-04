import { Injectable, Inject, OnModuleInit, Logger } from '@nestjs/common';
import { Db } from 'mongodb';
import { MONGO_DB } from './database.constants';

@Injectable()
export class EnsureIndexesService implements OnModuleInit {
  private readonly logger = new Logger(EnsureIndexesService.name);

  constructor(@Inject(MONGO_DB) private readonly db: Db) {}

  async onModuleInit(): Promise<void> {
    try {
      await Promise.all([
        this.db.collection('essays').createIndex(
          { userId: 1, submittedAt: -1 },
          { background: true },
        ),
        this.db.collection('essays').createIndex(
          { userId: 1, questionId: 1, submittedAt: -1 },
          { background: true, sparse: true },
        ),
        this.db.collection('grading_results').createIndex(
          { userId: 1, gradedAt: -1 },
          { background: true },
        ),
        this.db.collection('grading_results').createIndex(
          { essayId: 1 },
          { background: true, unique: true },
        ),
        this.db.collection('grading_results').createIndex(
          { gradedAt: -1, userId: 1 },
          { background: true },
        ),
        this.db.collection('ai_usage_logs').createIndex(
          { userId: 1, createdAt: -1 },
          { background: true },
        ),
        this.db.collection('ai_usage_logs').createIndex(
          { createdAt: -1, model: 1 },
          { background: true },
        ),
        this.db.collection('user_settings').createIndex(
          { userId: 1 },
          { unique: true, background: true },
        ),
        this.db.collection('user_progress_stats').createIndex(
          { userId: 1 },
          { unique: true, background: true },
        ),
      ]);
      this.logger.log('Database indexes ensured');
    } catch (err) {
      this.logger.warn('Failed to ensure indexes — will retry on next startup', err);
    }
  }
}
