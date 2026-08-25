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
        // Admin submission counts $match on questionId alone; the compound
        // index above is userId-prefixed and cannot serve that query, so this
        // single-field index keeps the page-scoped aggregate off a full
        // collection scan. sparse: essays without a question reference skip it.
        this.db.collection('essays').createIndex(
          { questionId: 1 },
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
        // Payment orders
        this.db.collection('orders').createIndex(
          { orderCode: 1 },
          { unique: true, background: true },
        ),
        this.db.collection('orders').createIndex(
          { userId: 1, status: 1 },
          { background: true },
        ),
        this.db.collection('orders').createIndex(
          { status: 1, expiresAt: 1 },
          { background: true },
        ),
        // Subscriptions
        this.db.collection('subscriptions').createIndex(
          { userId: 1 },
          { unique: true, background: true },
        ),
        this.db.collection('subscriptions').createIndex(
          { status: 1, endDate: 1 },
          { background: true },
        ),
        // Transactions
        this.db.collection('transactions').createIndex(
          { userId: 1, transactionDate: -1 },
          { background: true },
        ),
        this.db.collection('transactions').createIndex(
          { sepayId: 1 },
          { unique: true, background: true },
        ),
        this.db.collection('transactions').createIndex(
          { orderId: 1 },
          { background: true },
        ),
        // Vocabulary cache
        this.db.collection('vocabulary_cache').createIndex(
          { word: 1, direction: 1 },
          { unique: true, background: true },
        ),
        // Email leads
        this.db.collection('email_leads').createIndex(
          { email: 1 },
          { unique: true, background: true },
        ),
        // Shared submissions
        this.db.collection('submission_shares').createIndex(
          { shareToken: 1 },
          { unique: true, background: true },
        ),
        this.db.collection('submission_shares').createIndex(
          { submissionId: 1 },
          { unique: true, background: true },
        ),
        this.db.collection('share_comments').createIndex(
          { shareId: 1, createdAt: -1 },
          { background: true },
        ),
        // Product feedback (operational review by createdAt desc)
        this.db.collection('feedback').createIndex(
          { createdAt: -1 },
          { background: true },
        ),
        // Crawl run history — GET /admin/questions/crawl-status sorts by
        // finishedAt desc + limit(1); without this index that becomes an
        // in-memory sort over a full collection scan (32MB sort-memory cap).
        this.db.collection('crawl_runs').createIndex(
          { finishedAt: -1 },
          { background: true },
        ),
        this.db.collection('telemetry_wait_events').createIndex(
          { createdAt: 1 },
          { expireAfterSeconds: 2_592_000, background: true },
        ),
      ]);
      this.logger.log('Database indexes ensured');
    } catch (err) {
      this.logger.warn('Failed to ensure indexes — will retry on next startup', err);
    }
  }
}
