import {
  Controller,
  Post,
  Param,
  Body,
  HttpCode,
  HttpStatus,
  BadRequestException,
  PayloadTooLargeException,
  UseGuards,
  UploadedFile,
  UseFilters,
  UseInterceptors,
  Req,
  Res,
  Logger,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import {
  emailGradingReportRequestSchema,
  ensureGradingPdfRequestSchema,
  essayTypeSchema,
  fileEssaySubmissionSchema,
  fullTestGradingRequestSchema,
  gradingRequestSchema,
  SERVER_PDF_DISABLED_CODE,
  type EmailGradingPdfResponse,
  type EmailGradingReportResponse,
  type EnsureGradingPdfResponse,
  type EssaySubmission,
  type FileGradingSubmitResponse,
  type FullTestGradingSubmitResponse,
  type FullTestTaskResult,
  type GradingRewriteResponse,
  type GradingSubmitResponse,
  type NoResponseGradingResult,
} from '@writebuddy/contracts';
import { z } from 'zod';
import { AuthGuard } from '../auth/auth.guard';
import { TierAwareQuotaGuard } from '../throttle/tier-aware-quota.guard';
import { QuotaService } from '../quota/quota.service';
import { QuotaCost } from '../quota/quota-cost.decorator';
import { UserId } from '../auth/user-id.decorator';
import type { AuthenticatedRequest } from '../auth/authenticated-request.interface';
import { GradingService } from './grading.service';
import { GradingRewriteService } from './grading-rewrite.service';
import { FileExtractionService } from './file-extraction.service';
import { ReleaseReservedQuotaOnErrorFilter } from './release-reserved-quota-on-error.filter';
import {
  GradingEmailRateLimitedException,
  GradingEmailService,
  GRADING_EMAIL_MAX_PDF_BYTES,
} from './grading-email.service';
import { FullTestSessionService } from './pdf/full-test-session.service';
import { GradingPdfArtifactService } from './pdf/grading-pdf-artifact.service';
import { GradingPdfJobService } from './pdf/grading-pdf-job.service';

const MAX_UPLOAD_SIZE_BYTES = 10 * 1024 * 1024;
const FILE_UPLOAD_LIMITS = {
  fileSize: MAX_UPLOAD_SIZE_BYTES,
  files: 1,
  fields: 4,
  fieldNameSize: 50,
  fieldSize: 8192,
  parts: 5,
};
const EMAIL_PDF_UPLOAD_LIMITS = {
  fileSize: GRADING_EMAIL_MAX_PDF_BYTES,
  files: 1,
  fields: 3,
  fieldNameSize: 50,
  fieldSize: 8192,
  parts: 4,
};
const fileGradingMetadataSchema = z.object({
  question: z.string().min(1).max(2000),
  task: z.enum(['task1', 'task2']),
  type: essayTypeSchema,
  questionId: z.string().optional(),
});
const emailGradingPdfMetadataSchema = z.object({
  submissionId: z.string().min(1),
  mode: z.enum(['single', 'full-test']).default('single'),
  overallBand: z.coerce.number().optional(),
});

function createNoResponseGradingResult(essay: EssaySubmission): NoResponseGradingResult {
  const createCriterion = () => ({
    band: 0 as const,
    description: 'Không có bài làm.',
    strengths: [],
    weaknesses: [],
    suggestions: [],
  });

  return {
    status: 'no_response',
    overallBand: 0,
    taskResponse: createCriterion(),
    coherenceCohesion: createCriterion(),
    lexicalResource: createCriterion(),
    grammaticalRange: createCriterion(),
    essay,
    errors: [],
    wordCount: 0,
  };
}

/** A skipped task has no stored essay, so it contributes no submission id to the session. */
function submissionIdOf(result: FullTestTaskResult | null): string | null {
  if (!result || 'status' in result) return null;
  return result.submissionId ?? null;
}

@Controller()
export class GradingController {
  private readonly logger = new Logger(GradingController.name);

  constructor(
    private readonly gradingService: GradingService,
    private readonly gradingRewriteService: GradingRewriteService,
    private readonly quotaService: QuotaService,
    private readonly fileExtractionService: FileExtractionService,
    private readonly gradingEmailService: GradingEmailService,
    private readonly fullTestSessionService: FullTestSessionService,
    private readonly gradingPdfArtifactService: GradingPdfArtifactService,
    private readonly gradingPdfJobService: GradingPdfJobService,
  ) {}

  @Post('grading')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AuthGuard, TierAwareQuotaGuard)
  async submitGrading(
    @Body() body: unknown,
    @UserId() userId: string,
    @Req() request: AuthenticatedRequest,
  ): Promise<GradingSubmitResponse> {
    const parsed = gradingRequestSchema.safeParse(body);

    if (!parsed.success) {
      await this.releaseReservedQuota(request);
      throw new BadRequestException({
        ok: false,
        message: 'Invalid grading request',
        issues: parsed.error.flatten(),
      });
    }

    try {
      const result = await this.gradingService.gradeEssay(parsed.data, userId);
      this.enqueueSubmissionPdf(userId, result.submissionId);
      return { status: 'completed', result };
    } catch (err) {
      await this.releaseReservedQuota(request);
      throw err;
    }
  }

  @Post('grading/from-file')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AuthGuard, TierAwareQuotaGuard)
  @UseFilters(ReleaseReservedQuotaOnErrorFilter)
  @UseInterceptors(FileInterceptor('file', { limits: FILE_UPLOAD_LIMITS }))
  async submitFileGrading(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() body: Record<string, string>,
    @UserId() userId: string,
    @Req() request: AuthenticatedRequest,
  ): Promise<FileGradingSubmitResponse> {
    if (!file) {
      return this.throwAfterQuotaRelease(request, new BadRequestException({
        ok: false,
        message: 'Missing essay file',
      }));
    }

    if (file.size > MAX_UPLOAD_SIZE_BYTES) {
      return this.throwAfterQuotaRelease(request, new PayloadTooLargeException({
        ok: false,
        message: 'File must be under 10 MB',
      }));
    }

    const parsed = fileGradingMetadataSchema.safeParse(body);
    if (!parsed.success) {
      return this.throwAfterQuotaRelease(request, new BadRequestException({
        ok: false,
        message: 'Invalid file grading request',
        issues: parsed.error.flatten(),
      }));
    }

    try {
      const content = await this.fileExtractionService.extractText(file);
      const essayParsed = fileEssaySubmissionSchema.safeParse({ ...parsed.data, content });
      if (!essayParsed.success) {
        throw new BadRequestException({
          ok: false,
          message: 'Invalid extracted essay content',
          issues: essayParsed.error.flatten(),
        });
      }

      const essay = essayParsed.data;
      const result = await this.gradingService.gradeEssay({ essay }, userId);
      this.enqueueSubmissionPdf(userId, result.submissionId);
      return { status: 'completed', result };
    } catch (err) {
      await this.releaseReservedQuota(request);
      throw err;
    }
  }

  /**
   * Server PDF path: JSON body with a scope, no upload. The multipart `email-pdf` endpoint stays
   * for deployments where `GRADING_PDF_PUBLIC_URL` is unset.
   */
  @Post('grading/email-report')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AuthGuard)
  async emailGradingReport(
    @Body() body: unknown,
    @UserId() userId: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<EmailGradingReportResponse> {
    const parsed = emailGradingReportRequestSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        ok: false,
        message: 'Invalid email report request',
        issues: parsed.error.flatten(),
      });
    }

    try {
      return await this.gradingEmailService.sendGradingReportEmail({
        userId,
        scope: parsed.data,
      });
    } catch (err) {
      if (err instanceof GradingEmailRateLimitedException) {
        response.setHeader('Retry-After', String(err.retryAfterSeconds));
      }
      throw err;
    }
  }

  @Post('grading/email-pdf')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AuthGuard)
  @UseInterceptors(FileInterceptor('file', { limits: EMAIL_PDF_UPLOAD_LIMITS }))
  async emailGradingPdf(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() body: Record<string, string>,
    @UserId() userId: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<EmailGradingPdfResponse> {
    if (!file) {
      throw new BadRequestException({ ok: false, message: 'Missing PDF file' });
    }

    if (file.size > GRADING_EMAIL_MAX_PDF_BYTES) {
      throw new PayloadTooLargeException({ ok: false, message: 'PDF must be under 8 MB' });
    }

    const parsed = emailGradingPdfMetadataSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        ok: false,
        message: 'Invalid email PDF request',
        issues: parsed.error.flatten(),
      });
    }

    try {
      return await this.gradingEmailService.sendGradingPdfEmail({
        userId,
        submissionId: parsed.data.submissionId,
        pdfBuffer: file.buffer,
        mode: parsed.data.mode,
        overallBand: parsed.data.overallBand,
      });
    } catch (err) {
      if (err instanceof GradingEmailRateLimitedException) {
        response.setHeader('Retry-After', String(err.retryAfterSeconds));
      }
      throw err;
    }
  }

  @Post('grading/full-test')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AuthGuard, TierAwareQuotaGuard)
  @QuotaCost(2)
  async submitFullTestGrading(
    @Body() body: unknown,
    @UserId() userId: string,
    @Req() request: AuthenticatedRequest,
  ): Promise<FullTestGradingSubmitResponse> {
    const parsed = fullTestGradingRequestSchema.safeParse(body);

    if (!parsed.success) {
      await this.releaseReservedQuota(request);
      throw new BadRequestException({
        ok: false,
        message: 'Invalid full test grading request',
        issues: parsed.error.flatten(),
      });
    }

    const task1Essay = parsed.data.essays.task1;
    let task1Result: FullTestTaskResult;
    if (task1Essay.content.trim() === '') {
      task1Result = createNoResponseGradingResult(task1Essay);
    } else {
      try {
        task1Result = await this.gradingService.gradeEssay({ essay: task1Essay }, userId);
      } catch (err) {
        await this.releaseReservedQuota(request);
        throw err;
      }
    }

    const task2Essay = parsed.data.essays.task2;
    if (task2Essay.content.trim() === '') {
      const task2Result = createNoResponseGradingResult(task2Essay);
      return {
        status: 'completed',
        task1Result,
        task2Result,
        ...(await this.persistFullTestSession(userId, task1Result, task2Result)),
      };
    }

    try {
      const task2Result = await this.gradingService.gradeEssay({ essay: task2Essay }, userId);
      return {
        status: 'completed',
        task1Result,
        task2Result,
        ...(await this.persistFullTestSession(userId, task1Result, task2Result)),
      };
    } catch (err) {
      this.logger.warn(`Full test Task 2 grading failed for user ${userId}`, err);
      return {
        status: 'partial',
        task1Result,
        task2Error: 'Task 2 grading failed. Please retry Task 2 from the results screen.',
        ...(await this.persistFullTestSession(userId, task1Result, null)),
      };
    }
  }

  @Post('grading/pdf/ensure')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AuthGuard)
  async ensureGradingPdf(
    @Body() body: unknown,
    @UserId() userId: string,
  ): Promise<EnsureGradingPdfResponse> {
    const parsed = ensureGradingPdfRequestSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        ok: false,
        message: 'Invalid grading PDF request',
        issues: parsed.error.flatten(),
      });
    }

    if (!this.gradingPdfArtifactService.isEnabled()) {
      throw new BadRequestException({
        ok: false,
        code: SERVER_PDF_DISABLED_CODE,
        message: 'Server-side PDF generation is not enabled for this deployment.',
      });
    }

    return this.gradingPdfArtifactService.ensure(userId, parsed.data);
  }

  /**
   * Full Test grades two essays through separate `gradeEssay` calls, so the pairing is recorded
   * here once rather than inside the grading service, which would create a session per task.
   */
  private async persistFullTestSession(
    userId: string,
    task1Result: FullTestTaskResult,
    task2Result: FullTestTaskResult | null,
  ): Promise<{ fullTestSessionId?: string }> {
    try {
      const sessionId = await this.fullTestSessionService.create({
        userId,
        task1SubmissionId: submissionIdOf(task1Result),
        task2SubmissionId: submissionIdOf(task2Result),
      });
      if (sessionId) {
        this.gradingPdfJobService.enqueue(userId, { scopeType: 'full-test', scopeId: sessionId });
        return { fullTestSessionId: sessionId };
      }
      return {};
    } catch (err) {
      // The report pairing is a convenience; losing it must not fail a successful grading.
      this.logger.warn(`Failed to persist full test session for user ${userId}`, err);
      return {};
    }
  }

  private enqueueSubmissionPdf(userId: string, submissionId: string | undefined): void {
    if (!submissionId) return;
    this.gradingPdfJobService.enqueue(userId, { scopeType: 'submission', scopeId: submissionId });
  }

  @Post('grading/:submissionId/rewrite')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AuthGuard, TierAwareQuotaGuard)
  async generateRewrite(
    @Param('submissionId') submissionId: string,
    @UserId() userId: string,
    @Req() request: AuthenticatedRequest,
  ): Promise<GradingRewriteResponse> {
    try {
      return await this.gradingRewriteService.generateFullEssayRewrite(userId, submissionId);
    } catch (err) {
      if (!providerWorkStarted(err)) await this.releaseReservedQuota(request);
      throw err;
    }
  }

  private async releaseReservedQuota(request: AuthenticatedRequest): Promise<void> {
    const reservation = request.quotaReservation;
    if (!reservation) return;

    await this.quotaService.releaseSlots(request.userId, reservation.cost, reservation.dateKey);
    request.quotaReservation = undefined;
  }

  private async throwAfterQuotaRelease(request: AuthenticatedRequest, error: Error): Promise<never> {
    await this.releaseReservedQuota(request);
    throw error;
  }
}

function providerWorkStarted(error: unknown): boolean {
  return typeof error === 'object'
    && error !== null
    && 'providerStarted' in error
    && (error as { providerStarted?: unknown }).providerStarted === true;
}
