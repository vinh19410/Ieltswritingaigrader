import {
  BadRequestException,
  Controller,
  Get,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  adminFeedbackListQuerySchema,
  type AdminFeedbackListResponse,
  type AdminMeResponse,
} from '@writebuddy/contracts';
import { AuthGuard } from '../auth/auth.guard';
import { AdminGuard } from '../auth/admin.guard';
import { FeedbackService } from '../feedback/feedback.service';

@Controller('admin')
@UseGuards(AuthGuard, AdminGuard)
export class AdminController {
  constructor(private readonly feedbackService: FeedbackService) {}

  @Get('me')
  me(): AdminMeResponse {
    return { ok: true };
  }

  @Get('feedback')
  async listFeedback(
    @Query() query: Record<string, unknown>,
  ): Promise<AdminFeedbackListResponse> {
    const parsed = adminFeedbackListQuerySchema.safeParse(query);
    if (!parsed.success) {
      throw new BadRequestException({
        message: 'Invalid query',
        issues: parsed.error.flatten(),
      });
    }

    return this.feedbackService.listForAdmin(parsed.data.page, parsed.data.limit);
  }
}
