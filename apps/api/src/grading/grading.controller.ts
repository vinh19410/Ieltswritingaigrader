import {
  Controller,
  Post,
  Body,
  HttpCode,
  HttpStatus,
  BadRequestException,
} from '@nestjs/common';
import { gradingRequestSchema } from '@ielts-writing-ai-grader/contracts';
import { GradingService } from './grading.service';

@Controller()
export class GradingController {
  constructor(private readonly gradingService: GradingService) {}

  @Post('grading')
  @HttpCode(HttpStatus.OK)
  async submitGrading(@Body() body: unknown) {
    const parsed = gradingRequestSchema.safeParse(body);

    if (!parsed.success) {
      throw new BadRequestException({
        ok: false,
        message: 'Invalid grading request',
        issues: parsed.error.flatten(),
      });
    }

    return this.gradingService.gradeEssay(parsed.data);
  }
}
