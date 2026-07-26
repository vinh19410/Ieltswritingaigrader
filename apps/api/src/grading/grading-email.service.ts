import {
  BadGatewayException,
  BadRequestException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  SERVER_PDF_DISABLED_CODE,
  SERVER_PDF_NOT_READY_CODE,
  type GradingPdfScope,
} from '@writebuddy/contracts';
import { Db, ObjectId } from 'mongodb';
import { MONGO_DB } from '../database/database.constants';
import { NotificationService } from '../notification/notification.service';
import type { GradingReportBreakdownItem } from '../notification/grading-report-email-template';
import { buildGradingReportEmailBreakdown } from './grading-report-email-breakdown';
import { FullTestSessionService } from './pdf/full-test-session.service';
import { GradingPdfArtifactService } from './pdf/grading-pdf-artifact.service';
import { GradingPdfSourceService } from './pdf/grading-pdf-source.service';

const PDF_MAGIC_BYTES = Buffer.from('%PDF-', 'ascii');
export const GRADING_EMAIL_MAX_PDF_BYTES = 8 * 1024 * 1024;
export const GRADING_EMAIL_DAILY_LIMIT = 3;

/** Thrown when the caller has exhausted the daily grading-email cap; carries Retry-After seconds. */
export class GradingEmailRateLimitedException extends HttpException {
  constructor(readonly retryAfterSeconds: number) {
    super(
      {
        ok: false,
        code: 'GRADING_EMAIL_DAILY_LIMIT_REACHED',
        message: 'Daily email limit reached. Please try again tomorrow.',
      },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}

export interface SendGradingPdfEmailInput {
  userId: string;
  submissionId: string;
  pdfBuffer: Buffer;
  mode: 'single' | 'full-test';
  overallBand?: number;
}

export interface SendGradingReportEmailInput {
  userId: string;
  scope: GradingPdfScope;
}

export interface SendGradingPdfEmailResult {
  ok: true;
  messageId: string;
}

type SentLogStatus = 'pending' | 'sent';

@Injectable()
export class GradingEmailService implements OnModuleInit {
  private readonly logger = new Logger(GradingEmailService.name);
  private readonly counters;
  private readonly sentLog;

  constructor(
    @Inject(MONGO_DB) private readonly db: Db,
    private readonly notificationService: NotificationService,
    private readonly gradingPdfArtifacts: GradingPdfArtifactService,
    private readonly gradingPdfSource: GradingPdfSourceService,
    private readonly fullTestSessions: FullTestSessionService,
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

  async sendGradingPdfEmail(input: SendGradingPdfEmailInput): Promise<SendGradingPdfEmailResult> {
    this.assertPdfMagic(input.pdfBuffer);
    await this.assertOwnership(input.userId, input.submissionId);

    const prior = await this.sentLog.findOne({ userId: input.userId, submissionId: input.submissionId });
    if (prior?.status === 'sent' && typeof prior.messageId === 'string') {
      return { ok: true, messageId: prior.messageId };
    }
    if (prior?.status === 'pending') {
      // Another request already holds the send lock for this submission.
      return { ok: true, messageId: typeof prior.messageId === 'string' ? prior.messageId : 'pending' };
    }

    // Cheap local check before Clerk / Resend (avoids external calls once the daily cap is exhausted).
    await this.assertDailyCapAvailable(input.userId);

    const recipient = await this.notificationService.getVerifiedPrimaryEmail(input.userId);
    if (!recipient) {
      throw new UnprocessableEntityException({
        ok: false,
        code: 'NO_VERIFIED_PRIMARY_EMAIL',
        message: 'A verified primary email is required to send the grading report.',
      });
    }

    // Atomic concurrency lock: unique {userId, submissionId} must succeed before quota or Resend.
    const reserved = await this.tryReserveSendSlot(input.userId, input.submissionId);
    if (!reserved.acquired) {
      return reserved.result;
    }

    try {
      await this.reserveDailySlot(input.userId);

      // Attachment path only has a submissionId. Rebuild criterion tiles for single essays from
      // Mongo; Full Test needs a session id we do not receive here, so those emails omit the grid.
      const breakdown = await this.tryBuildAttachmentBreakdown(input.userId, input);

      const exportedAtIso = new Date().toISOString();
      const { messageId } = await this.notificationService.sendGradingReport({
        to: recipient,
        mode: input.mode,
        overallBand: input.overallBand,
        exportedAtIso,
        breakdown,
        attachment: {
          filename: this.buildFilename(input.mode, exportedAtIso),
          content: input.pdfBuffer,
        },
      });

      await this.markSendComplete(input.userId, input.submissionId, messageId);
      return { ok: true, messageId };
    } catch (err) {
      await this.releaseSendSlot(input.userId, input.submissionId);
      if (err instanceof GradingEmailRateLimitedException) {
        throw err;
      }
      this.logger.error(`Failed to email grading report for submission ${input.submissionId}`, err);
      throw new BadGatewayException({
        ok: false,
        code: 'GRADING_EMAIL_SEND_FAILED',
        message: 'Failed to send the grading report email. Please try again later.',
      });
    }
  }

  /**
   * Server-side path: ensure the PDF is on R2, then email an HTML link. Never attaches PDF bytes.
   * The send-log key is the scope id so Full Test sessions share the same idempotency rules.
   */
  async sendGradingReportEmail(input: SendGradingReportEmailInput): Promise<SendGradingPdfEmailResult> {
    if (!this.gradingPdfArtifacts.isEnabled()) {
      throw new BadRequestException({
        ok: false,
        code: SERVER_PDF_DISABLED_CODE,
        message: 'Server-side PDF generation is not enabled for this deployment.',
      });
    }

    await this.assertScopeOwnership(input.userId, input.scope);

    const sendKey = input.scope.scopeId;
    const prior = await this.sentLog.findOne({ userId: input.userId, submissionId: sendKey });
    if (prior?.status === 'sent' && typeof prior.messageId === 'string') {
      return { ok: true, messageId: prior.messageId };
    }
    if (prior?.status === 'pending') {
      return { ok: true, messageId: typeof prior.messageId === 'string' ? prior.messageId : 'pending' };
    }

    await this.assertDailyCapAvailable(input.userId);

    const recipient = await this.notificationService.getVerifiedPrimaryEmail(input.userId);
    if (!recipient) {
      throw new UnprocessableEntityException({
        ok: false,
        code: 'NO_VERIFIED_PRIMARY_EMAIL',
        message: 'A verified primary email is required to send the grading report.',
      });
    }

    const reserved = await this.tryReserveSendSlot(input.userId, sendKey);
    if (!reserved.acquired) {
      return reserved.result;
    }

    try {
      const ensured = await this.gradingPdfArtifacts.ensure(input.userId, input.scope);
      if (ensured.status !== 'ready' || !ensured.publicUrl) {
        throw new ServiceUnavailableException({
          ok: false,
          code: SERVER_PDF_NOT_READY_CODE,
          message: 'The grading report PDF is not ready yet. Please try again shortly.',
        });
      }

      const document = await this.gradingPdfSource.buildDocument(input.userId, input.scope);
      await this.reserveDailySlot(input.userId);

      const exportedAtIso = new Date().toISOString();
      const { messageId } = await this.notificationService.sendGradingReport({
        to: recipient,
        mode: document.mode,
        overallBand: document.overallBand,
        exportedAtIso,
        breakdown: buildGradingReportEmailBreakdown(document),
        pdfUrl: ensured.publicUrl,
      });

      await this.markSendComplete(input.userId, sendKey, messageId);
      return { ok: true, messageId };
    } catch (err) {
      await this.releaseSendSlot(input.userId, sendKey);
      if (
        err instanceof GradingEmailRateLimitedException ||
        err instanceof ServiceUnavailableException ||
        err instanceof BadRequestException ||
        err instanceof NotFoundException ||
        err instanceof UnprocessableEntityException
      ) {
        throw err;
      }
      this.logger.error(`Failed to email grading report for ${input.scope.scopeType}:${sendKey}`, err);
      throw new BadGatewayException({
        ok: false,
        code: 'GRADING_EMAIL_SEND_FAILED',
        message: 'Failed to send the grading report email. Please try again later.',
      });
    }
  }

  /**
   * Insert a pending send-log row to claim the unique {userId, submissionId} lock.
   * Duplicate-key means a concurrent request already owns the send — do not call Resend again.
   */
  private async tryReserveSendSlot(
    userId: string,
    submissionId: string,
  ): Promise<
    | { acquired: true }
    | { acquired: false; result: SendGradingPdfEmailResult }
  > {
    try {
      await this.sentLog.insertOne({
        userId,
        submissionId,
        status: 'pending' satisfies SentLogStatus,
        messageId: null,
        createdAt: new Date(),
      });
      return { acquired: true };
    } catch (err) {
      if (!isDuplicateKeyError(err)) throw err;
      const existing = await this.sentLog.findOne({ userId, submissionId });
      if (existing?.status === 'sent' && typeof existing.messageId === 'string') {
        return { acquired: false, result: { ok: true, messageId: existing.messageId } };
      }
      return {
        acquired: false,
        result: {
          ok: true,
          messageId: typeof existing?.messageId === 'string' ? existing.messageId : 'pending',
        },
      };
    }
  }

  private async markSendComplete(userId: string, submissionId: string, messageId: string): Promise<void> {
    await this.sentLog.updateOne(
      { userId, submissionId },
      { $set: { status: 'sent' satisfies SentLogStatus, messageId, completedAt: new Date() } },
    );
  }

  /** Allow retry after a failed Resend / quota reservation by clearing the pending lock. */
  private async releaseSendSlot(userId: string, submissionId: string): Promise<void> {
    try {
      await this.sentLog.deleteOne({ userId, submissionId, status: 'pending' });
    } catch (err) {
      this.logger.warn(`Failed to release pending grading-email lock for ${submissionId}`, err);
    }
  }

  private assertPdfMagic(buffer: Buffer): void {
    if (buffer.length < PDF_MAGIC_BYTES.length || !buffer.subarray(0, PDF_MAGIC_BYTES.length).equals(PDF_MAGIC_BYTES)) {
      throw new BadRequestException({
        ok: false,
        code: 'INVALID_PDF',
        message: 'Uploaded file is not a valid PDF.',
      });
    }
  }

  private async assertOwnership(userId: string, submissionId: string): Promise<void> {
    if (!ObjectId.isValid(submissionId)) {
      throw new NotFoundException('Submission not found');
    }
    const essay = await this.db.collection('essays').findOne({ _id: new ObjectId(submissionId), userId });
    if (!essay) {
      throw new NotFoundException('Submission not found');
    }
  }

  private async assertScopeOwnership(userId: string, scope: GradingPdfScope): Promise<void> {
    if (scope.scopeType === 'submission') {
      await this.assertOwnership(userId, scope.scopeId);
      return;
    }

    const session = await this.fullTestSessions.findOwned(userId, scope.scopeId);
    if (!session) {
      throw new NotFoundException('Full test session not found');
    }
  }

  private utcDateKey(now = new Date()): string {
    return now.toISOString().slice(0, 10);
  }

  private retryAfterSecondsFrom(now: Date, dateKey: string): number {
    const resetAt = new Date(`${dateKey}T00:00:00.000Z`);
    resetAt.setUTCDate(resetAt.getUTCDate() + 1);
    return Math.max(1, Math.ceil((resetAt.getTime() - now.getTime()) / 1000));
  }

  /** Read-only short-circuit before Clerk / Resend when the daily counter is already at the cap. */
  private async assertDailyCapAvailable(userId: string): Promise<void> {
    const now = new Date();
    const dateKey = this.utcDateKey(now);
    const existing = await this.counters.findOne({ userId, dateKey });
    if (existing && typeof existing.count === 'number' && existing.count >= GRADING_EMAIL_DAILY_LIMIT) {
      throw new GradingEmailRateLimitedException(this.retryAfterSecondsFrom(now, dateKey));
    }
  }

  private async reserveDailySlot(userId: string): Promise<void> {
    const now = new Date();
    const dateKey = this.utcDateKey(now);
    const retryAfterSeconds = this.retryAfterSecondsFrom(now, dateKey);
    const maxExistingCount = GRADING_EMAIL_DAILY_LIMIT - 1;

    let result;
    try {
      result = await this.counters.findOneAndUpdate(
        { userId, dateKey, count: { $lte: maxExistingCount } },
        { $inc: { count: 1 }, $setOnInsert: { createdAt: now } },
        { upsert: true, returnDocument: 'after' },
      );
    } catch (err) {
      if (isDuplicateKeyError(err)) {
        throw new GradingEmailRateLimitedException(retryAfterSeconds);
      }
      throw err;
    }

    if (!result) {
      throw new GradingEmailRateLimitedException(retryAfterSeconds);
    }
  }

  private buildFilename(mode: 'single' | 'full-test', exportedAtIso: string): string {
    const stamp = exportedAtIso.replace(/[:.]/g, '-').slice(0, 16);
    return `writebuddy-grading-${mode}-${stamp}.pdf`;
  }

  /**
   * Best-effort criterion tiles for the client-rendered attachment path. Full Test needs a session
   * id the multipart endpoint never receives, so those emails keep the overall band only.
   */
  private async tryBuildAttachmentBreakdown(
    userId: string,
    input: Pick<SendGradingPdfEmailInput, 'mode' | 'submissionId'>,
  ): Promise<GradingReportBreakdownItem[] | undefined> {
    if (input.mode !== 'single') return undefined;

    try {
      const document = await this.gradingPdfSource.buildDocument(userId, {
        scopeType: 'submission',
        scopeId: input.submissionId,
      });
      const breakdown = buildGradingReportEmailBreakdown(document);
      return breakdown.length > 0 ? breakdown : undefined;
    } catch (err) {
      this.logger.warn(
        `Could not rebuild grading email breakdown for submission ${input.submissionId}; sending without tiles`,
        err,
      );
      return undefined;
    }
  }
}

function isDuplicateKeyError(err: unknown): boolean {
  return typeof err === 'object' && err !== null && 'code' in err && (err as { code?: number }).code === 11000;
}
