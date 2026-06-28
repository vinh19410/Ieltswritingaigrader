import { Controller, Get, Query, Param, HttpException, HttpStatus } from '@nestjs/common';
import { WritingQuestionsService } from './writing-questions.service';
import { WritingGuideService } from './writing-guide.service';
import { CollocationService } from './collocation.service';
import { SampleEssayService } from './sample-essay.service';

@Controller()
export class WritingQuestionsController {
  constructor(
    private readonly writingQuestionsService: WritingQuestionsService,
    private readonly writingGuideService: WritingGuideService,
    private readonly collocationService: CollocationService,
    private readonly sampleEssayService: SampleEssayService,
  ) {}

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
      const message =
        error instanceof Error ? error.message : 'MongoDB connection failed';
      console.error('[writing-questions] MongoDB error:', message);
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
      const message = error instanceof Error ? error.message : 'MongoDB connection failed';
      console.error('[writing-questions] MongoDB error:', message);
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
      const message = error instanceof Error ? error.message : 'AI generation failed';
      console.error('[writing-guide] Error:', message);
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
      const message = error instanceof Error ? error.message : 'AI generation failed';
      console.error('[collocations] Error:', message);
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
      const message = error instanceof Error ? error.message : 'AI generation failed';
      console.error('[sample-essay] Error:', message);
      throw new HttpException('Sample essay generation failed', HttpStatus.SERVICE_UNAVAILABLE);
    }
  }
}
