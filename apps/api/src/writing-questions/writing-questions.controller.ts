import { Controller, Get, Query, HttpException, HttpStatus } from '@nestjs/common';
import { WritingQuestionsService } from './writing-questions.service';

@Controller()
export class WritingQuestionsController {
  constructor(private readonly writingQuestionsService: WritingQuestionsService) {}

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
}
