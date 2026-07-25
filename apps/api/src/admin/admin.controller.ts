import {
  BadRequestException,
  Controller,
  Get,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  adminFeedbackListQuerySchema,
  adminUsersListQuerySchema,
  type AdminFeedbackListResponse,
  type AdminMeResponse,
  type AdminUsersListResponse,
} from '@writebuddy/contracts';
import { AuthGuard } from '../auth/auth.guard';
import { AdminGuard } from '../auth/admin.guard';
import { FeedbackService } from '../feedback/feedback.service';
import { AdminUsersService } from './admin-users.service';

@Controller('admin')
@UseGuards(AuthGuard, AdminGuard)
export class AdminController {
  constructor(
    private readonly feedbackService: FeedbackService,
    private readonly adminUsersService: AdminUsersService,
  ) {}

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

  @Get('users')
  async listUsers(
    @Query() query: Record<string, unknown>,
  ): Promise<AdminUsersListResponse> {
    const parsed = adminUsersListQuerySchema.safeParse(query);
    if (!parsed.success) {
      throw new BadRequestException({
        message: 'Invalid query',
        issues: parsed.error.flatten(),
      });
    }

    return this.adminUsersService.list(parsed.data);
  }
}
