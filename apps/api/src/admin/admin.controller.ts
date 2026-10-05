import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  Patch,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  adminFeedbackListQuerySchema,
  adminFeedbackSetStatusSchema,
  adminUserSubmissionsListQuerySchema,
  adminUsersListQuerySchema,
  type AdminFeedbackItem,
  type AdminFeedbackListResponse,
  type AdminMeResponse,
  type AdminUserDetail,
  type AdminUsersListResponse,
  type PaginatedResponse,
  type SubmissionDetail,
  type SubmissionListItem,
} from '@writebuddy/contracts';
import { AuthGuard } from '../auth/auth.guard';
import { AdminGuard } from '../auth/admin.guard';
import { RequireAdminRoles } from '../auth/require-admin-roles.decorator';
import type { AuthenticatedRequest } from '../auth/authenticated-request.interface';
import { FeedbackService } from '../feedback/feedback.service';
import { AdminUsersService } from './admin-users.service';

@Controller('admin')
@UseGuards(AuthGuard, AdminGuard)
export class AdminController {
  constructor(
    private readonly feedbackService: FeedbackService,
    private readonly adminUsersService: AdminUsersService,
  ) {}

  /**
   * Role lookup for the web console. Open to content editors so the client
   * can gate sections before routing; AdminGuard has already resolved and
   * attached `adminRole` by the time this handler runs. Fail closed instead
   * of defaulting to a role if the guard ever stops attaching it.
   */
  @Get('me')
  @RequireAdminRoles('admin', 'content-editor')
  me(@Req() request: AuthenticatedRequest): AdminMeResponse {
    if (!request.adminRole) {
      throw new ForbiddenException('Admin access required');
    }
    return { ok: true, role: request.adminRole };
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

    return this.feedbackService.listForAdmin(
      parsed.data.page,
      parsed.data.limit,
      parsed.data.status,
    );
  }

  @Patch('feedback/:id/status')
  async setFeedbackStatus(
    @Param('id') id: string,
    @Body() body: unknown,
  ): Promise<AdminFeedbackItem> {
    const parsed = adminFeedbackSetStatusSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: 'Invalid request',
        issues: parsed.error.flatten(),
      });
    }
    return this.feedbackService.setStatusForAdmin(id, parsed.data.status);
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

  @Get('users/:userId')
  async getUser(@Param('userId') userId: string): Promise<AdminUserDetail> {
    return this.adminUsersService.getUser(userId);
  }

  @Get('users/:userId/submissions')
  async listUserSubmissions(
    @Param('userId') userId: string,
    @Query() query: Record<string, unknown>,
  ): Promise<PaginatedResponse<SubmissionListItem>> {
    const parsed = adminUserSubmissionsListQuerySchema.safeParse(query);
    if (!parsed.success) {
      throw new BadRequestException({
        message: 'Invalid query',
        issues: parsed.error.flatten(),
      });
    }

    return this.adminUsersService.listSubmissions(
      userId,
      parsed.data.page,
      parsed.data.limit,
    );
  }

  @Get('users/:userId/submissions/:submissionId')
  async getUserSubmission(
    @Param('userId') userId: string,
    @Param('submissionId') submissionId: string,
  ): Promise<SubmissionDetail> {
    return this.adminUsersService.getSubmission(userId, submissionId);
  }
}
