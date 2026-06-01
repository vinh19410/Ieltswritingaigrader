import { Controller, Get, Patch, Body, UseGuards, BadRequestException } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { UserId } from '../auth/user-id.decorator';
import { UserSettingsService } from './user-settings.service';
import { updateUserSettingsRequestSchema } from '@ielts-writing-ai-grader/contracts';

@Controller('user-settings')
@UseGuards(AuthGuard)
export class UserSettingsController {
  constructor(private readonly userSettingsService: UserSettingsService) {}

  @Get()
  getSettings(@UserId() userId: string) {
    return this.userSettingsService.getSettings(userId);
  }

  @Patch()
  updateSettings(@UserId() userId: string, @Body() body: unknown) {
    const parsed = updateUserSettingsRequestSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.issues[0]?.message ?? 'Invalid request body');
    }
    return this.userSettingsService.updateSettings(userId, parsed.data);
  }
}
