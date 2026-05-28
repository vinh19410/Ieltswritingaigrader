import { Controller, Get, Param, Query, UseGuards, ParseIntPipe, DefaultValuePipe } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { UserId } from '../auth/user-id.decorator';
import { SubmissionsService } from './submissions.service';

@Controller('submissions')
@UseGuards(AuthGuard)
export class SubmissionsController {
  constructor(private readonly submissionsService: SubmissionsService) {}

  @Get()
  findAll(
    @UserId() userId: string,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(10), ParseIntPipe) limit: number,
  ) {
    return this.submissionsService.findAll(userId, Math.max(page, 1), Math.min(Math.max(limit, 1), 50));
  }

  @Get('question/:questionId')
  findByQuestion(
    @UserId() userId: string,
    @Param('questionId') questionId: string,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(10), ParseIntPipe) limit: number,
  ) {
    return this.submissionsService.findByQuestion(userId, questionId, Math.max(page, 1), Math.min(Math.max(limit, 1), 50));
  }

  @Get(':id')
  findOne(@UserId() userId: string, @Param('id') id: string) {
    return this.submissionsService.findOne(userId, id);
  }
}
