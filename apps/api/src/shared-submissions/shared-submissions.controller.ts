import {
  BadRequestException,
  Body,
  Controller,
  DefaultValuePipe,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import {
  createShareCommentSchema,
  updateShareCommentSchema,
  updateSubmissionShareSchema,
} from '@writebuddy/contracts';
import { AuthGuard } from '../auth/auth.guard';
import { UserId } from '../auth/user-id.decorator';
import { SharedCommentThrottleGuard } from './shared-comment-throttle.guard';
import { SharedSubmissionsService } from './shared-submissions.service';

@Controller()
@UseGuards(AuthGuard)
export class SharedSubmissionsController {
  constructor(private readonly sharedSubmissionsService: SharedSubmissionsService) {}

  @Get('submissions/:submissionId/share')
  getOwnerShare(
    @UserId() userId: string,
    @Param('submissionId') submissionId: string,
  ) {
    return this.sharedSubmissionsService.getOwnerShareState(userId, submissionId);
  }

  @Put('submissions/:submissionId/share')
  setOwnerShare(
    @UserId() userId: string,
    @Param('submissionId') submissionId: string,
    @Body() body: unknown,
  ) {
    const parsed = updateSubmissionShareSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({ message: 'Invalid request', issues: parsed.error.flatten() });
    }
    return this.sharedSubmissionsService.setOwnerShareEnabled(
      userId,
      submissionId,
      parsed.data.enabled,
    );
  }

  @Get('shared-submissions/:shareToken')
  getShared(
    @UserId() userId: string,
    @Param('shareToken') shareToken: string,
  ) {
    return this.sharedSubmissionsService.getSharedSubmission(shareToken, userId);
  }

  @Get('shared-submissions/:shareToken/comments')
  listComments(
    @UserId() userId: string,
    @Param('shareToken') shareToken: string,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit: number,
  ) {
    return this.sharedSubmissionsService.listComments(shareToken, userId, page, limit);
  }

  @Post('shared-submissions/:shareToken/comments')
  @SkipThrottle()
  @UseGuards(SharedCommentThrottleGuard)
  createComment(
    @UserId() userId: string,
    @Param('shareToken') shareToken: string,
    @Body() body: unknown,
  ) {
    const parsed = createShareCommentSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({ message: 'Invalid request', issues: parsed.error.flatten() });
    }
    return this.sharedSubmissionsService.createComment(shareToken, userId, parsed.data);
  }

  @Patch('shared-submissions/:shareToken/comments/:commentId')
  @SkipThrottle()
  @UseGuards(SharedCommentThrottleGuard)
  updateComment(
    @UserId() userId: string,
    @Param('shareToken') shareToken: string,
    @Param('commentId') commentId: string,
    @Body() body: unknown,
  ) {
    const parsed = updateShareCommentSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({ message: 'Invalid request', issues: parsed.error.flatten() });
    }
    return this.sharedSubmissionsService.updateComment(shareToken, userId, commentId, parsed.data);
  }

  @Delete('shared-submissions/:shareToken/comments/:commentId')
  @SkipThrottle()
  @UseGuards(SharedCommentThrottleGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteComment(
    @UserId() userId: string,
    @Param('shareToken') shareToken: string,
    @Param('commentId') commentId: string,
  ): Promise<void> {
    await this.sharedSubmissionsService.deleteComment(shareToken, userId, commentId);
  }
}
