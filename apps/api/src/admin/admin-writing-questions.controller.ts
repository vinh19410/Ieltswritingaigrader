import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  adminWritingQuestionCreateSchema,
  adminWritingQuestionSetStatusSchema,
  adminWritingQuestionUpdateSchema,
  adminWritingQuestionsBulkStatusSchema,
  adminWritingQuestionsListQuerySchema,
  type AdminWritingQuestionResponse,
  type AdminWritingQuestionsListResponse,
} from '@writebuddy/contracts';
import { AuthGuard } from '../auth/auth.guard';
import { AdminGuard } from '../auth/admin.guard';
import {
  AdminWritingQuestionsService,
  type AdminWritingQuestionsBulkStatusResult,
} from './admin-writing-questions.service';

@Controller('admin/questions')
@UseGuards(AuthGuard, AdminGuard)
export class AdminWritingQuestionsController {
  constructor(private readonly service: AdminWritingQuestionsService) {}

  @Get()
  async list(
    @Query() query: Record<string, unknown>,
  ): Promise<AdminWritingQuestionsListResponse> {
    const parsed = adminWritingQuestionsListQuerySchema.safeParse(query);
    if (!parsed.success) {
      throw new BadRequestException({
        message: 'Invalid query',
        issues: parsed.error.flatten(),
      });
    }

    return this.service.list(parsed.data);
  }

  @Post()
  async create(@Body() body: unknown): Promise<AdminWritingQuestionResponse> {
    const parsed = adminWritingQuestionCreateSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: 'Invalid body',
        issues: parsed.error.flatten(),
      });
    }

    return this.service.create(parsed.data);
  }

  // Registered before ':id' so a literal 'bulk-status' segment is not
  // swallowed by the ':id' param route (both are single-segment PATCH paths).
  @Patch('bulk-status')
  async bulkSetStatus(
    @Body() body: unknown,
  ): Promise<AdminWritingQuestionsBulkStatusResult> {
    const parsed = adminWritingQuestionsBulkStatusSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: 'Invalid body',
        issues: parsed.error.flatten(),
      });
    }

    return this.service.bulkSetStatus(parsed.data.ids, parsed.data.status);
  }

  @Patch(':id')
  async update(
    @Param('id') id: string,
    @Body() body: unknown,
  ): Promise<AdminWritingQuestionResponse> {
    const parsed = adminWritingQuestionUpdateSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: 'Invalid body',
        issues: parsed.error.flatten(),
      });
    }

    return this.service.update(id, parsed.data);
  }

  @Patch(':id/status')
  async setStatus(
    @Param('id') id: string,
    @Body() body: unknown,
  ): Promise<AdminWritingQuestionResponse> {
    const parsed = adminWritingQuestionSetStatusSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: 'Invalid body',
        issues: parsed.error.flatten(),
      });
    }

    return this.service.setStatus(id, parsed.data.status);
  }

  @Delete(':id')
  async archive(@Param('id') id: string): Promise<AdminWritingQuestionResponse> {
    return this.service.archive(id);
  }
}
