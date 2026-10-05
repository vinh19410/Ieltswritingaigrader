import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ServiceUnavailableException,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Logger,
  NotFoundException,
  Param,
  Patch,
  PayloadTooLargeException,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import {
  adminCollocationsPatchSchema,
  adminSampleEssayPatchSchema,
  adminWritingGuidePatchSchema,
  adminWritingQuestionCreateSchema,
  adminWritingQuestionSetStatusSchema,
  adminWritingQuestionUpdateSchema,
  adminWritingQuestionsBulkStatusSchema,
  adminWritingQuestionsListQuerySchema,
  type AdminCollocationsSurfaceResponse,
  type AdminCrawlStatusResponse,
  type AdminCrawlTriggerResponse,
  type AdminQuestionUploadImageResponse,
  type AdminSampleEssaySurfaceResponse,
  type AdminSurfaceCascade,
  type AdminWritingGuideSurfaceResponse,
  type AdminWritingQuestionResponse,
  type AdminWritingQuestionsListResponse,
} from '@writebuddy/contracts';
import { AuthGuard } from '../auth/auth.guard';
import { AdminGuard } from '../auth/admin.guard';
import { RequireAdminRoles } from '../auth/require-admin-roles.decorator';
import { UserId } from '../auth/user-id.decorator';
import {
  ConcurrentCrawlError,
  CrawlWritingQuestionsService,
} from '../writing-question-crawler/crawl-writing-questions.service';
import { toCrawlRunDto } from './admin-crawl-run-mapper';
import { AdminQuestionLearningContentService } from './admin-question-learning-content.service';
import {
  AdminWritingQuestionsService,
  type AdminWritingQuestionsBulkStatusResult,
} from './admin-writing-questions.service';
import { WritingGuideService } from '../writing-questions/writing-guide.service';
import { CollocationService } from '../writing-questions/collocation.service';
import { SampleEssayFrameworkService } from '../writing-questions/sample-essay-framework.service';
import { IELTS_WRITING_FRAMEWORK_VERSION } from '../ielts-writing-framework/ielts-writing-framework';

const SURFACE_GENERATE_THROTTLE = { default: { limit: 2, ttl: 60000 } } as const;
const ARCHIVED_GENERATE_MESSAGE = 'Không tạo nội dung AI cho câu hỏi archived';
const ESSAY_DEPS_MESSAGE = 'Cần hướng dẫn và collocations current trước khi tạo bài mẫu';

const UPLOAD_IMAGE_MAX_BYTES = 10 * 1024 * 1024;
const UPLOAD_IMAGE_LIMITS = {
  fileSize: UPLOAD_IMAGE_MAX_BYTES,
  files: 1,
};

@Controller('admin/questions')
@UseGuards(AuthGuard, AdminGuard)
@RequireAdminRoles('admin', 'content-editor')
export class AdminWritingQuestionsController {
  private readonly logger = new Logger(AdminWritingQuestionsController.name);

  constructor(
    private readonly service: AdminWritingQuestionsService,
    private readonly learningContent: AdminQuestionLearningContentService,
    private readonly crawl: CrawlWritingQuestionsService,
    private readonly writingGuideService: WritingGuideService,
    private readonly collocationService: CollocationService,
    private readonly sampleEssayFrameworkService: SampleEssayFrameworkService,
  ) {}

  @Get()
  async list(
    @Query() query: Record<string, unknown>,
  ): Promise<AdminWritingQuestionsListResponse> {
    const parsed = adminWritingQuestionsListQuerySchema.safeParse(query);
    if (!parsed.success) {
      throw new BadRequestException({
        message: 'Invalid query',
        issues: parsed.error.flatten(),
      });
    }

    return this.service.list(parsed.data);
  }

  // Literal routes ('crawl', 'crawl-status') declared ahead of the ':id'
  // routes below, matching the existing convention on this controller.
  // crawl-status is a single-segment GET like GET(':id') further down, so
  // this declaration order is what keeps the literal path from being
  // swallowed by the param route.
  @Post('crawl')
  @HttpCode(HttpStatus.ACCEPTED) // only applies to the return path below —
  // ConflictException carries its own 409 status when a run is in progress.
  async triggerCrawl(@UserId() userId: string): Promise<AdminCrawlTriggerResponse> {
    if (this.crawl.isRunning) {
      throw new ConflictException({ started: false, running: true });
    }
    // NO await between the isRunning check above and the runCrawl call below
    // (TOCTOU): inserting one would let two concurrent requests both pass the
    // check before either sets the mutex. `runCrawl` itself re-checks and
    // throws `ConcurrentCrawlError` as the authoritative guard; this check is
    // only an advisory fast-path so the common case gets an immediate 409.
    void this.crawl
      .runCrawl({ apply: true, source: 'admin-manual', triggeredBy: userId })
      .catch((err) => {
        // Distinguish reject-because-already-running (a rare race if an
        // await were ever inserted above) from a real crawl failure — avoid
        // misdiagnosing a skip as a failure.
        if (err instanceof ConcurrentCrawlError) {
          this.logger.warn('admin manual crawl skipped: crawl already in progress');
        } else {
          this.logger.error('admin manual crawl failed', (err as Error).message);
        }
      });
    return { started: true, running: true };
  }

  @Get('crawl-status')
  async crawlStatus(): Promise<AdminCrawlStatusResponse> {
    const last = await this.crawl.getLastRun();
    return { running: this.crawl.isRunning, lastRun: last ? toCrawlRunDto(last) : null };
  }

  // Declared after the literal crawl-status route above and before any other
  // `:id` route: a single-segment GET param route registered first would
  // swallow the literal path.
  @Get(':id')
  async getById(@Param('id') id: string): Promise<AdminWritingQuestionResponse> {
    return this.service.getById(id);
  }

  // Cached learning-surface reads: parse-only, any status, zero AI calls.
  // Stale-but-parseable caches return 200 with a `validity` flag so the admin
  // console can edit them; only absent/unparseable caches 404.
  @Get(':id/writing-guide')
  async getWritingGuide(@Param('id') id: string): Promise<AdminWritingGuideSurfaceResponse> {
    return this.learningContent.getWritingGuide(id);
  }

  @Get(':id/collocations')
  async getCollocations(@Param('id') id: string): Promise<AdminCollocationsSurfaceResponse> {
    return this.learningContent.getCollocations(id);
  }

  @Get(':id/sample-essay')
  async getSampleEssay(@Param('id') id: string): Promise<AdminSampleEssaySurfaceResponse> {
    return this.learningContent.getSampleEssay(id);
  }

  @Post()
  async create(@Body() body: unknown): Promise<AdminWritingQuestionResponse> {
    const parsed = adminWritingQuestionCreateSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: 'Invalid body',
        issues: parsed.error.flatten(),
      });
    }

    return this.service.create(parsed.data);
  }

  // Literal segment before any `:id` POST routes. Multipart only — no DB write.
  @Post('upload-image')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(FileInterceptor('file', { limits: UPLOAD_IMAGE_LIMITS }))
  async uploadImage(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() body: { existingImageUrl?: string; questionId?: string },
  ): Promise<AdminQuestionUploadImageResponse> {
    if (!file) throw new BadRequestException('Thiếu file');
    if (file.size > UPLOAD_IMAGE_MAX_BYTES) {
      throw new PayloadTooLargeException('File phải nhỏ hơn 10MB');
    }
    return this.service.uploadImage({
      file: { buffer: file.buffer, mimetype: file.mimetype, size: file.size },
      existingImageUrl: body.existingImageUrl,
      questionId: body.questionId,
    });
  }

  // Registered before ':id' so a literal 'bulk-status' segment is not
  // swallowed by the ':id' param route (both are single-segment PATCH paths).
  @Patch('bulk-status')
  async bulkSetStatus(
    @Body() body: unknown,
  ): Promise<AdminWritingQuestionsBulkStatusResult> {
    const parsed = adminWritingQuestionsBulkStatusSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: 'Invalid body',
        issues: parsed.error.flatten(),
      });
    }

    return this.service.bulkSetStatus(parsed.data.ids, parsed.data.status);
  }

  @Patch(':id')
  async update(
    @Param('id') id: string,
    @Body() body: unknown,
  ): Promise<AdminWritingQuestionResponse & { cascade?: AdminSurfaceCascade }> {
    const parsed = adminWritingQuestionUpdateSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: 'Invalid body',
        issues: parsed.error.flatten(),
      });
    }

    return this.service.update(id, parsed.data);
  }

  @Patch(':id/status')
  async setStatus(
    @Param('id') id: string,
    @Body() body: unknown,
  ): Promise<AdminWritingQuestionResponse> {
    const parsed = adminWritingQuestionSetStatusSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: 'Invalid body',
        issues: parsed.error.flatten(),
      });
    }

    return this.service.setStatus(id, parsed.data.status);
  }

  // Learning-surface edits: validate + stamp what the admin typed — zero AI
  // calls, caches are only ever written through these dedicated verb routes
  // (never nested inside PATCH ':id').
  @Patch(':id/writing-guide')
  async updateWritingGuide(
    @Param('id') id: string,
    @Body() body: unknown,
  ): Promise<AdminWritingGuideSurfaceResponse> {
    const parsed = adminWritingGuidePatchSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: 'Invalid body',
        issues: parsed.error.flatten(),
      });
    }

    return this.learningContent.updateWritingGuide(id, parsed.data);
  }

  @Patch(':id/collocations')
  async updateCollocations(
    @Param('id') id: string,
    @Body() body: unknown,
  ): Promise<AdminCollocationsSurfaceResponse> {
    const parsed = adminCollocationsPatchSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: 'Invalid body',
        issues: parsed.error.flatten(),
      });
    }

    return this.learningContent.updateCollocations(id, parsed.data);
  }

  @Patch(':id/sample-essay')
  async updateSampleEssay(
    @Param('id') id: string,
    @Body() body: unknown,
  ): Promise<AdminSampleEssaySurfaceResponse> {
    const parsed = adminSampleEssayPatchSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: 'Invalid body',
        issues: parsed.error.flatten(),
      });
    }

    return this.learningContent.updateSampleEssay(id, parsed.data);
  }

  @Delete(':id')
  async archive(@Param('id') id: string): Promise<AdminWritingQuestionResponse> {
    return this.service.archive(id);
  }

  // Dedicated action verb (not folded into PATCH ':id') so a manual
  // re-dewatermark trigger is separately auditable/testable from a generic
  // field edit. `@HttpCode(HttpStatus.OK)` overrides Nest's default 201 for
  // `@Post`, since this returns the existing (updated) resource rather than
  // creating a new one.
  @Post(':id/remove-watermark')
  @HttpCode(HttpStatus.OK)
  async removeWatermark(@Param('id') id: string): Promise<AdminWritingQuestionResponse> {
    return this.service.removeWatermark(id);
  }

  @Post(':id/generate-writing-guide')
  @HttpCode(HttpStatus.OK)
  @Throttle(SURFACE_GENERATE_THROTTLE)
  async generateWritingGuide(
    @Param('id') id: string,
    @UserId() userId: string,
    @Query('force') force?: string,
  ): Promise<AdminWritingGuideSurfaceResponse> {
    await this.assertGeneratable(id);
    try {
      const generated = await this.writingGuideService.getOrGenerateGuide(id, {
        allowUnpublished: true,
        operatorUserId: userId,
        force: force === 'true',
      });
      if (!generated) throw new NotFoundException('Writing question not found');
      return this.learningContent.getWritingGuide(id);
    } catch (error) {
      if (error instanceof NotFoundException || error instanceof ConflictException) throw error;
      this.logger.error(
        `admin guide generation failed for ${id}: ${error instanceof Error ? error.message : String(error)}`,
      );
      throw new ServiceUnavailableException('Writing guide generation failed');
    }
  }

  @Post(':id/generate-collocations')
  @HttpCode(HttpStatus.OK)
  @Throttle(SURFACE_GENERATE_THROTTLE)
  async generateCollocations(
    @Param('id') id: string,
    @UserId() userId: string,
    @Query('force') force?: string,
  ): Promise<AdminCollocationsSurfaceResponse> {
    await this.assertGeneratable(id);
    try {
      const generated = await this.collocationService.getOrGenerateSuggestions(id, {
        allowUnpublished: true,
        operatorUserId: userId,
        force: force === 'true',
      });
      if (!generated) throw new NotFoundException('Writing question not found');
      return this.learningContent.getCollocations(id);
    } catch (error) {
      if (error instanceof NotFoundException || error instanceof ConflictException) throw error;
      this.logger.error(
        `admin collocation generation failed for ${id}: ${error instanceof Error ? error.message : String(error)}`,
      );
      throw new ServiceUnavailableException('Collocation generation failed');
    }
  }

  @Post(':id/generate-sample-essay')
  @HttpCode(HttpStatus.OK)
  @Throttle(SURFACE_GENERATE_THROTTLE)
  async generateSampleEssay(
    @Param('id') id: string,
    @UserId() userId: string,
    @Query('force') force?: string,
  ): Promise<AdminSampleEssaySurfaceResponse> {
    await this.assertGeneratable(id);
    await this.assertEssayDependenciesCurrent(id);
    try {
      await this.sampleEssayFrameworkService.generateOnDemand(
        id,
        IELTS_WRITING_FRAMEWORK_VERSION,
        {
          allowUnpublished: true,
          operatorUserId: userId,
          force: force === 'true',
        },
      );
      return this.learningContent.getSampleEssay(id);
    } catch (error) {
      if (error instanceof NotFoundException || error instanceof ConflictException) throw error;
      this.logger.error(
        `admin sample essay generation failed for ${id}: ${error instanceof Error ? error.message : String(error)}`,
      );
      throw new ServiceUnavailableException('Sample essay generation failed');
    }
  }

  private async assertGeneratable(id: string): Promise<void> {
    const question = await this.service.getById(id);
    if (question.status === 'archived') {
      throw new ConflictException(ARCHIVED_GENERATE_MESSAGE);
    }
  }

  private async assertEssayDependenciesCurrent(id: string): Promise<void> {
    try {
      const [guide, collocations] = await Promise.all([
        this.learningContent.getWritingGuide(id),
        this.learningContent.getCollocations(id),
      ]);
      if (guide.validity !== 'current' || collocations.validity !== 'current') {
        throw new ConflictException(ESSAY_DEPS_MESSAGE);
      }
    } catch (error) {
      if (error instanceof ConflictException) throw error;
      throw new ConflictException(ESSAY_DEPS_MESSAGE);
    }
  }
}
