import { Inject, Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import type { GradingPdfScope } from '@writebuddy/contracts';
import { Db, ObjectId } from 'mongodb';
import { MONGO_DB } from '../../database/database.constants';
import { GRADING_PDF_TEMPLATE_VERSION, GradingPdfArtifactService } from './grading-pdf-artifact.service';
import { GradingPdfStorageService } from './grading-pdf-storage.service';

const MAX_ATTEMPTS = 3;

type JobStatus = 'queued' | 'running' | 'ready' | 'failed';

/**
 * Fire-and-forget PDF generation after grading. The HTTP response never waits on render;
 * email and download call `ensure` if they arrive before the job finishes.
 */
@Injectable()
export class GradingPdfJobService {
  private readonly logger = new Logger(GradingPdfJobService.name);
  private readonly jobs;
  private readonly artifacts;
  private draining = false;

  constructor(
    @Inject(MONGO_DB) private readonly db: Db,
    private readonly artifactsService: GradingPdfArtifactService,
    private readonly storage: GradingPdfStorageService,
  ) {
    this.jobs = this.db.collection('grading_pdf_jobs');
    this.artifacts = this.db.collection('grading_pdf_artifacts');
    void this.jobs
      .createIndex({ status: 1, nextRunAt: 1 })
      .catch((err) => this.logger.warn('Failed to ensure grading_pdf_jobs status index', err));
    void this.jobs
      .createIndex(
        { scopeType: 1, scopeId: 1, templateVersion: 1 },
        { unique: true },
      )
      .catch((err) => this.logger.warn('Failed to ensure grading_pdf_jobs unique index', err));
  }

  /** Safe to call after the grading response is already on the wire. */
  enqueue(userId: string, scope: GradingPdfScope): void {
    if (!this.artifactsService.isEnabled()) return;

    setImmediate(() => {
      void this.insertQueued(userId, scope)
        .then(() => this.drain())
        .catch((err) => this.logger.warn(`Failed to enqueue grading PDF job for ${scope.scopeId}`, err));
    });
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async pollQueuedJobs(): Promise<void> {
    if (!this.artifactsService.isEnabled()) return;
    await this.drain();
  }

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async cleanupExpiredArtifacts(): Promise<void> {
    if (!this.artifactsService.isEnabled()) return;

    const expired = await this.artifacts
      .find({ status: 'ready', expiresAt: { $lte: new Date() } })
      .project({ r2Key: 1 })
      .limit(100)
      .toArray();

    const keys = expired
      .map((doc) => (typeof doc.r2Key === 'string' ? doc.r2Key : null))
      .filter((key): key is string => Boolean(key));

    if (keys.length) {
      await this.storage.deleteMany(keys);
      await this.artifacts.deleteMany({
        _id: { $in: expired.map((doc) => doc._id) },
      });
      this.logger.log(`Removed ${keys.length} expired grading PDF artifacts`);
    }
  }

  private async insertQueued(userId: string, scope: GradingPdfScope): Promise<void> {
    const now = new Date();
    try {
      await this.jobs.updateOne(
        {
          scopeType: scope.scopeType,
          scopeId: scope.scopeId,
          templateVersion: GRADING_PDF_TEMPLATE_VERSION,
        },
        {
          $setOnInsert: {
            userId,
            status: 'queued' satisfies JobStatus,
            attempts: 0,
            nextRunAt: now,
            createdAt: now,
          },
          $set: { updatedAt: now },
        },
        { upsert: true },
      );
    } catch (err) {
      // Unique races are fine — another enqueue already owns the row.
      if (!isDuplicateKeyError(err)) throw err;
    }
  }

  private async drain(): Promise<void> {
    if (this.draining) return;
    this.draining = true;
    try {
      for (;;) {
        const job = await this.claimNext();
        if (!job) break;
        await this.process(job);
      }
    } finally {
      this.draining = false;
    }
  }

  private async claimNext(): Promise<{
    _id: ObjectId;
    userId: string;
    scopeType: GradingPdfScope['scopeType'];
    scopeId: string;
    attempts: number;
  } | null> {
    const now = new Date();
    const claimed = await this.jobs.findOneAndUpdate(
      {
        status: 'queued',
        nextRunAt: { $lte: now },
        attempts: { $lt: MAX_ATTEMPTS },
      },
      {
        $set: { status: 'running' satisfies JobStatus, updatedAt: now },
        $inc: { attempts: 1 },
      },
      { sort: { nextRunAt: 1 }, returnDocument: 'after' },
    );

    if (!claimed) return null;
    return {
      _id: claimed._id,
      userId: claimed.userId,
      scopeType: claimed.scopeType,
      scopeId: claimed.scopeId,
      attempts: claimed.attempts,
    };
  }

  private async process(job: {
    _id: ObjectId;
    userId: string;
    scopeType: GradingPdfScope['scopeType'];
    scopeId: string;
    attempts: number;
  }): Promise<void> {
    try {
      await this.artifactsService.ensure(job.userId, {
        scopeType: job.scopeType,
        scopeId: job.scopeId,
      });
      await this.jobs.updateOne(
        { _id: job._id },
        { $set: { status: 'ready' satisfies JobStatus, updatedAt: new Date() } },
      );
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'Unknown job failure';
      const failedPermanently = job.attempts >= MAX_ATTEMPTS;
      const nextRunAt = new Date(Date.now() + job.attempts * 30_000);
      await this.jobs.updateOne(
        { _id: job._id },
        {
          $set: {
            status: (failedPermanently ? 'failed' : 'queued') satisfies JobStatus,
            failureReason: reason,
            nextRunAt,
            updatedAt: new Date(),
          },
        },
      );
      this.logger.warn(
        `Grading PDF job ${job.scopeType}:${job.scopeId} attempt ${job.attempts} failed: ${reason}`,
      );
    }
  }
}

function isDuplicateKeyError(err: unknown): boolean {
  return typeof err === 'object' && err !== null && 'code' in err && (err as { code?: number }).code === 11000;
}
