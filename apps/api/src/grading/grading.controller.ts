import {
  Controller,
  Post,
  Body,
  HttpCode,
  HttpStatus,
  BadRequestException,
} from '@nestjs/common';
import {
  gradingRequestSchema,
  createPlaceholderGradingResponse,
} from '@ielts-writing-ai-grader/contracts';

@Controller()
export class GradingController {
  @Post('grading')
  @HttpCode(HttpStatus.ACCEPTED)
  submitGrading(@Body() body: unknown) {
    const parsed = gradingRequestSchema.safeParse(body);

    if (!parsed.success) {
      throw new BadRequestException({
        ok: false,
        message: 'Invalid grading request',
        issues: parsed.error.flatten(),
      });
    }

    return createPlaceholderGradingResponse(parsed.data);
  }
}
