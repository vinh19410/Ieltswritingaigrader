import {
  Controller,
  Post,
  Body,
  HttpCode,
  HttpStatus,
  BadRequestException,
  UseGuards,
} from '@nestjs/common';
import { gradingRequestSchema } from '@ielts-writing-ai-grader/contracts';
import { AuthGuard } from '../auth/auth.guard';
import { UserId } from '../auth/user-id.decorator';
import { GradingService } from './grading.service';

@Controller()
export class GradingController {
  constructor(private readonly gradingService: GradingService) {}

  @Post('grading')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AuthGuard)
  async submitGrading(@Body() body: unknown, @UserId() userId: string) {
    const parsed = gradingRequestSchema.safeParse(body);

    if (!parsed.success) {
      throw new BadRequestException({
        ok: false,
        message: 'Invalid grading request',
        issues: parsed.error.flatten(),
      });
    }

    return this.gradingService.gradeEssay(parsed.data, userId);
  }
}
