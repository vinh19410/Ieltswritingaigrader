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
  Logger,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  essayTypeSchema,
  fileEssaySubmissionSchema,
  fullTestGradingRequestSchema,
  fullTestOverallBand,
  gradingRequestSchema,
  type EssaySubmission,
  type FileGradingSubmitResponse,
  type FullTestGradingSubmitResponse,
  type FullTestTaskResult,
  type GradingResponse,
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
import { GradingEmailService } from './grading-email.service';
import { buildGradingReportEmailBreakdown } from './grading-report-email-breakdown';
import { FullTestSessionService } from './full-test-session.service';

const MAX_UPLOAD_SIZE_BYTES = 10 * 1024 * 1024;
const FILE_UPLOAD_LIMITS = {
  fileSize: MAX_UPLOAD_SIZE_BYTES,
  files: 1,
  fields: 4,
  fieldNameSize: 50,
  fieldSize: 8192,
  parts: 5,
};
const fileGradingMetadataSchema = z.object({
  question: z.string().min(1).max(2000),
  task: z.enum(['task1', 'task2']),
  type: essayTypeSchema,
  questionId: z.string().optional(),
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

/**
 * Band a task contributes to the Full Test overall, matching the in-app results view: a graded task
 * uses its overall band, a no-response task counts as 0, and an absent task drops out entirely.
 */
function bandOfTask(result: FullTestTaskResult | null): number | null {
  if (!result) return null;
  if ('status' in result) return result.status === 'no_response' ? 0 : null;
  return result.overallBand;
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
      this.autoSendSingleReport(userId, result);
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
      this.autoSendSingleReport(userId, result);
      return { status: 'completed', result };
    } catch (err) {
      await this.releaseReservedQuota(request);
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
    const started = Date.now();
    try {
      const parsed = fullTestGradingRequestSchema.safeParse(body);

      if (!parsed.success) {
        await this.releaseReservedQuota(request);
        throw new BadRequestException({
          ok: false,
          message: 'Invalid full test grading request',
          issues: parsed.error.flatten(),
        });
      }

      const [t1, t2] = await Promise.all([
        this.gradeTaskInFullTest(parsed.data.essays.task1, userId),
        this.gradeTaskInFullTest(parsed.data.essays.task2, userId),
      ]);

      if (t1.ok) this.commitReservedTask(request);
      if (t2.ok) this.commitReservedTask(request);

      if (!t1.ok) {
        await this.releaseReservedQuota(request);
        throw t1.error;
      }

      if (!t2.ok) {
        this.logger.warn(`Full test Task 2 grading failed for user ${userId}`, t2.error);
        return {
          status: 'partial',
          task1Result: t1.result,
          task2Error: 'Task 2 grading failed. Please retry Task 2 from the results screen.',
          ...(await this.persistFullTestSession(userId, t1.result, null)),
        };
      }

      return {
        status: 'completed',
        task1Result: t1.result,
        task2Result: t2.result,
        ...(await this.persistFullTestSession(userId, t1.result, t2.result)),
      };
    } finally {
      this.logger.log({ route: 'grading/full-test', latencyMs: Date.now() - started });
    }
  }

  /**
   * Full Test grades two essays through separate `gradeEssay` calls, so the pairing is recorded
   * here once rather than inside the grading service, which would create a session per task.
   * Once persisted, the report auto-email is triggered against the durable session id.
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
        this.autoSendFullTestReport(userId, sessionId, task1Result, task2Result);
        return { fullTestSessionId: sessionId };
      }
      return {};
    } catch (err) {
      // The report pairing is a convenience; losing it must not fail a successful grading.
      this.logger.warn(`Failed to persist full test session for user ${userId}`, err);
      return {};
    }
  }

  /** Fire-and-forget the report email for a single graded essay; soft-fails inside the service. */
  private autoSendSingleReport(userId: string, result: GradingResponse): void {
    if (!result.submissionId) return;
    void this.gradingEmailService.autoSendAfterGrade({
      userId,
      sendKey: result.submissionId,
      deepLinkSubmissionId: result.submissionId,
      mode: 'single',
      overallBand: result.overallBand,
      breakdown: buildGradingReportEmailBreakdown({
        mode: 'single',
        taskResponseBand: result.taskResponse.band,
        coherenceCohesionBand: result.coherenceCohesion.band,
        lexicalResourceBand: result.lexicalResource.band,
        grammaticalRangeBand: result.grammaticalRange.band,
      }),
    });
  }

  /** Fire-and-forget the combined report email once per Full Test session. */
  private autoSendFullTestReport(
    userId: string,
    sessionId: string,
    task1Result: FullTestTaskResult,
    task2Result: FullTestTaskResult | null,
  ): void {
    const deepLinkSubmissionId = submissionIdOf(task1Result) ?? submissionIdOf(task2Result);
    if (!deepLinkSubmissionId) return;

    const task1Band = bandOfTask(task1Result);
    const task2Band = bandOfTask(task2Result);
    // Mirror the in-app results view: an overall band exists only when both tasks are present
    // (a no-response task counts as 0); if one task is missing entirely, no overall is reported.
    const overallBand =
      task1Band != null && task2Band != null ? fullTestOverallBand(task1Band, task2Band) : undefined;

    void this.gradingEmailService.autoSendAfterGrade({
      userId,
      sendKey: sessionId,
      deepLinkSubmissionId,
      mode: 'full-test',
      overallBand,
      breakdown: buildGradingReportEmailBreakdown({ mode: 'full-test', task1Band, task2Band }),
    });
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

  private async gradeTaskInFullTest(
    essay: EssaySubmission,
    userId: string,
  ): Promise<
    | { ok: true; result: FullTestTaskResult }
    | { ok: false; error: unknown }
  > {
    try {
      if (essay.content.trim() === '') {
        return { ok: true, result: createNoResponseGradingResult(essay) };
      }
      return { ok: true, result: await this.gradingService.gradeEssay({ essay }, userId) };
    } catch (error) {
      return { ok: false, error };
    }
  }

  private commitReservedTask(request: AuthenticatedRequest): void {
    const reservation = request.quotaReservation;
    if (!reservation) return;
    reservation.cost = Math.max(0, reservation.cost - 1);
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
