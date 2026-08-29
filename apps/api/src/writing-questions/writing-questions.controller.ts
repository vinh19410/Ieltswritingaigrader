import { Controller, Get, Logger, Query, Param, HttpException, HttpStatus } from '@nestjs/common';
import { WritingQuestionsService } from './writing-questions.service';
import { WritingGuideService } from './writing-guide.service';
import { CollocationService } from './collocation.service';
import { SampleEssayService } from './sample-essay.service';

@Controller()
export class WritingQuestionsController {
  private readonly logger = new Logger(WritingQuestionsController.name);

  constructor(
    private readonly writingQuestionsService: WritingQuestionsService,
    private readonly writingGuideService: WritingGuideService,
    private readonly collocationService: CollocationService,
    private readonly sampleEssayService: SampleEssayService,
  ) {}

  /**
   * Surface failures used to be logged as one bare message line, which hid
   * generation root causes: the retry loop wraps the provider failure in
   * `error.cause`, so both the stack and the cause chain must reach the log
   * for the 503 to be diagnosable.
   */
  private logSurfaceFailure(scope: string, error: unknown): void {
    const message = error instanceof Error ? error.message : String(error);
    const stack = error instanceof Error ? error.stack : undefined;
    const causes: string[] = [];
    let cause: unknown = error instanceof Error ? error.cause : undefined;
    while (cause !== undefined && cause !== null && causes.length < 5) {
      causes.push(cause instanceof Error ? `${cause.name}: ${cause.message}` : String(cause));
      cause = cause instanceof Error ? cause.cause : undefined;
    }
    this.logger.error(
      `[${scope}] ${message}${causes.length > 0 ? ` | cause: ${causes.join(' <- ')}` : ''}`,
      stack,
    );
  }

  @Get('writing-questions')
  async getWritingQuestions(
    @Query('task') task?: string,
    @Query('type') type?: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    try {
      return await this.writingQuestionsService.findQuestions({
        task,
        type,
        limit: limit ? Number(limit) : undefined,
        offset: offset ? Number(offset) : undefined,
      });
    } catch (error) {
      this.logSurfaceFailure('writing-questions', error);
      throw new HttpException('Service temporarily unavailable', HttpStatus.SERVICE_UNAVAILABLE);
    }
  }

  @Get('writing-questions/:id')
  async getWritingQuestion(@Param('id') id: string) {
    try {
      const question = await this.writingQuestionsService.findOneById(id);
      if (!question) {
        throw new HttpException('Question not found', HttpStatus.NOT_FOUND);
      }
      return question;
    } catch (error) {
      if (error instanceof HttpException) throw error;
      this.logSurfaceFailure(`writing-questions questionId=${id}`, error);
      throw new HttpException('Service temporarily unavailable', HttpStatus.SERVICE_UNAVAILABLE);
    }
  }

  @Get('writing-questions/:id/writing-guide')
  async getWritingGuide(@Param('id') id: string) {
    try {
      const guide = await this.writingGuideService.getOrGenerateGuide(id);
      if (!guide) {
        throw new HttpException('Question not found', HttpStatus.NOT_FOUND);
      }
      return guide;
    } catch (error) {
      if (error instanceof HttpException) throw error;
      this.logSurfaceFailure(`writing-guide questionId=${id}`, error);
      throw new HttpException('Writing guide generation failed', HttpStatus.SERVICE_UNAVAILABLE);
    }
  }

  @Get('writing-questions/:id/collocations')
  async getCollocationSuggestions(@Param('id') id: string) {
    try {
      const result = await this.collocationService.getOrGenerateSuggestions(id);
      if (!result) {
        throw new HttpException('Question not found', HttpStatus.NOT_FOUND);
      }
      return result;
    } catch (error) {
      if (error instanceof HttpException) throw error;
      this.logSurfaceFailure(`collocations questionId=${id}`, error);
      throw new HttpException('Collocation generation failed', HttpStatus.SERVICE_UNAVAILABLE);
    }
  }

  @Get('writing-questions/:id/sample-essay')
  async getSampleEssay(@Param('id') id: string) {
    try {
      const sampleEssay = await this.sampleEssayService.getOrGenerateSampleEssay(id);
      if (!sampleEssay) {
        throw new HttpException('Question not found', HttpStatus.NOT_FOUND);
      }
      return sampleEssay;
    } catch (error) {
      if (error instanceof HttpException) throw error;
      this.logSurfaceFailure(`sample-essay questionId=${id}`, error);
      throw new HttpException('Sample essay generation failed', HttpStatus.SERVICE_UNAVAILABLE);
    }
  }
}
