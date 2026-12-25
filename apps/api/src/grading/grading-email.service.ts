import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Db } from 'mongodb';
import { MONGO_DB } from '../database/database.constants';
import { NotificationService } from '../notification/notification.service';
import type { GradingReportBreakdownItem } from '../notification/grading-report-email-template';
import { UserSettingsService } from '../user-settings/user-settings.service';

export const GRADING_EMAIL_DAILY_LIMIT = 3;

/**
 * A `pending` send-log row older than this is assumed orphaned by a crash between claiming the slot
 * and recording the send, so a later grade may reclaim it. Kept well above a normal send round-trip.
 */
const PENDING_SEND_STALE_MS = 10 * 60 * 1000;

export interface AutoSendGradingReportInput {
  userId: string;
  /** Idempotency key: submission id for single, full-test session id for a Full Test. */
  sendKey: string;
  /** Durable submission the "Xem kết quả" CTA opens (`/submissions/{id}`). */
  deepLinkSubmissionId: string;
  mode: 'single' | 'full-test';
  overallBand?: number;
  breakdown?: GradingReportBreakdownItem[];
}

type SentLogStatus = 'pending' | 'sent';

/**
 * Sends the grading report email once per graded submission/session. Runs server-side right after a
 * successful grade, gated on the user's `emailGradingPdf` setting and a verified primary email.
 * Idempotent on `{userId, sendKey}`, daily-capped, and soft-failing: it never throws to the grading
 * request path, so a mail problem cannot degrade grading UX.
 */
@Injectable()
export class GradingEmailService implements OnModuleInit {
  private readonly logger = new Logger(GradingEmailService.name);
  private readonly counters;
  private readonly sentLog;

  constructor(
    @Inject(MONGO_DB) private readonly db: Db,
    private readonly notificationService: NotificationService,
    private readonly userSettingsService: UserSettingsService,
    private readonly configService: ConfigService,
  ) {
    this.counters = this.db.collection('grading_email_daily_counters');
    this.sentLog = this.db.collection('grading_email_sends');
  }

  async onModuleInit(): Promise<void> {
    try {
      await this.counters.createIndex({ userId: 1, dateKey: 1 }, { unique: true, background: true });
    } catch (err) {
      this.logger.warn('Failed to ensure grading email daily counter index — will retry on next startup', err);
    }
    try {
      await this.sentLog.createIndex({ userId: 1, submissionId: 1 }, { unique: true, background: true });
    } catch (err) {
      this.logger.warn('Failed to ensure grading email send-log index — will retry on next startup', err);
    }
  }

  /** Fire-and-forget from the grading controller. Resolves once the send attempt settles; never rejects. */
  async autoSendAfterGrade(input: AutoSendGradingReportInput): Promise<void> {
    try {
      const origin = this.resolveWebAppOrigin();
      if (!origin) {
        this.logger.warn('WEB_APP_ORIGIN is not configured — skipping grading report auto-email');
        return;
      }

      const settings = await this.userSettingsService.getSettings(input.userId);
      if (settings.emailGradingPdf !== true) return;

      if (await this.hasActiveSend(input.userId, input.sendKey)) return;

      // Cheap local check before Clerk / the email service once the daily cap is exhausted.
      if (await this.isDailyCapReached(input.userId)) return;

      const recipient = await this.notificationService.getVerifiedPrimaryEmail(input.userId);
      if (!recipient) return;

      // Atomic concurrency lock: unique {userId, sendKey} must succeed before quota or sending.
      if (!(await this.reserveSendSlot(input.userId, input.sendKey))) return;

      if (!(await this.reserveDailySlot(input.userId))) {
        await this.releaseSendSlot(input.userId, input.sendKey);
        return;
      }

      let messageId: string;
      try {
        const resultUrl = `${origin}/submissions/${input.deepLinkSubmissionId}`;
        ({ messageId } = await this.notificationService.sendGradingReport({
          to: recipient,
          mode: input.mode,
          overallBand: input.overallBand,
          exportedAtIso: new Date().toISOString(),
          breakdown: input.breakdown,
          resultUrl,
        }));
      } catch (err) {
        // The email never went out: give back both the daily slot and the lock so a later grade can retry.
        await this.releaseDailySlot(input.userId);
        await this.releaseSendSlot(input.userId, input.sendKey);
        this.logger.error(`Failed to auto-email grading report for ${input.mode}:${input.sendKey}`, err);
        return;
      }

      // Email is out. Only record completion now; releasing the lock here would allow a duplicate send.
      await this.markSendComplete(input.userId, input.sendKey, messageId).catch((err) =>
        this.logger.warn(`Grading report sent but marking the send-log complete failed for ${input.sendKey}`, err),
      );
    } catch (err) {
      // Auto-send is best-effort; a failure here must never surface to the grading request.
      this.logger.error(`Grading report auto-email failed for user ${input.userId}`, err);
    }
  }

  /**
   * True when a prior send for this key is already complete or in-flight. A `pending` row older than
   * {@link PENDING_SEND_STALE_MS} is treated as orphaned (crash mid-send) and cleared so a retry can run.
   */
  private async hasActiveSend(userId: string, sendKey: string): Promise<boolean> {
    const prior = await this.sentLog.findOne({ userId, submissionId: sendKey });
    if (!prior) return false;
    if (prior.status === 'sent') return true;
    if (prior.status !== 'pending') return false;

    const createdAt = prior.createdAt instanceof Date ? prior.createdAt : new Date(prior.createdAt);
    const isStale = Number.isFinite(createdAt.getTime()) && Date.now() - createdAt.getTime() > PENDING_SEND_STALE_MS;
    if (!isStale) return true;

    await this.releaseSendSlot(userId, sendKey);
    return false;
  }

  /** Absolute https origin (no trailing slash) the CTA deep links into, or null when unusable. */
  private resolveWebAppOrigin(): string | null {
    const raw = this.configService.get<string>('WEB_APP_ORIGIN');
    if (!raw) return null;
    const trimmed = raw.replace(/\/+$/, '');
    if (!/^https:\/\//i.test(trimmed)) {
      this.logger.warn('WEB_APP_ORIGIN must be an https URL — skipping grading report auto-email');
      return null;
    }
    return trimmed;
  }

  /**
   * Insert a pending send-log row to claim the unique {userId, sendKey} lock.
   * Duplicate-key means a concurrent request already owns the send — do not send again.
   */
  private async reserveSendSlot(userId: string, sendKey: string): Promise<boolean> {
    try {
      await this.sentLog.insertOne({
        userId,
        submissionId: sendKey,
        status: 'pending' satisfies SentLogStatus,
        messageId: null,
        createdAt: new Date(),
      });
      return true;
    } catch (err) {
      if (!isDuplicateKeyError(err)) throw err;
      return false;
    }
  }

  private async markSendComplete(userId: string, sendKey: string, messageId: string): Promise<void> {
    await this.sentLog.updateOne(
      { userId, submissionId: sendKey },
      { $set: { status: 'sent' satisfies SentLogStatus, messageId, completedAt: new Date() } },
    );
  }

  /** Allow retry after a failed send / quota reservation by clearing the pending lock. */
  private async releaseSendSlot(userId: string, sendKey: string): Promise<void> {
    try {
      await this.sentLog.deleteOne({ userId, submissionId: sendKey, status: 'pending' });
    } catch (err) {
      this.logger.warn(`Failed to release pending grading-email lock for ${sendKey}`, err);
    }
  }

  private utcDateKey(now = new Date()): string {
    return now.toISOString().slice(0, 10);
  }

  /** Read-only short-circuit before Clerk / the email service when the daily counter is already at the cap. */
  private async isDailyCapReached(userId: string): Promise<boolean> {
    const existing = await this.counters.findOne({ userId, dateKey: this.utcDateKey() });
    return Boolean(existing && typeof existing.count === 'number' && existing.count >= GRADING_EMAIL_DAILY_LIMIT);
  }

  /** Atomically claims a daily slot; returns false when the cap is already reached. */
  private async reserveDailySlot(userId: string): Promise<boolean> {
    const now = new Date();
    const dateKey = this.utcDateKey(now);
    const filter = { userId, dateKey, count: { $lte: GRADING_EMAIL_DAILY_LIMIT - 1 } };

    // First attempt may upsert today's counter. A concurrent upsert can race to a duplicate-key error;
    // in that case the counter now exists, so retry as a plain increment before concluding the cap is hit.
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const result = await this.counters.findOneAndUpdate(
          filter,
          { $inc: { count: 1 }, $setOnInsert: { createdAt: now } },
          { upsert: attempt === 0, returnDocument: 'after' },
        );
        if (result) return true;
        if (attempt === 1) return false;
      } catch (err) {
        if (!isDuplicateKeyError(err)) throw err;
        // Fall through to the no-upsert retry against the now-existing counter.
      }
    }
    return false;
  }

  /** Give back a daily slot claimed for a send that ultimately failed, never dropping below zero. */
  private async releaseDailySlot(userId: string): Promise<void> {
    try {
      await this.counters.updateOne(
        { userId, dateKey: this.utcDateKey(), count: { $gt: 0 } },
        { $inc: { count: -1 } },
      );
    } catch (err) {
      this.logger.warn(`Failed to release daily grading-email slot for user ${userId}`, err);
    }
  }
}

function isDuplicateKeyError(err: unknown): boolean {
  return typeof err === 'object' && err !== null && 'code' in err && (err as { code?: number }).code === 11000;
}
