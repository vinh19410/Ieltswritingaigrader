import { Controller, Get, Query, Req, UseGuards, Logger } from '@nestjs/common';
import type { Request } from 'express';
import { LeaderboardService } from './leaderboard.service';
import { leaderboardQuerySchema } from '@writebuddy/contracts';
import type { AuthenticatedRequest } from '../auth/authenticated-request.interface';
import { OptionalAuthGuard } from './optional-auth.guard';

@Controller('leaderboard')
export class LeaderboardController {
  private readonly logger = new Logger(LeaderboardController.name);

  constructor(private readonly leaderboardService: LeaderboardService) {}

  @Get()
  @UseGuards(OptionalAuthGuard)
  async getLeaderboard(
    @Query() rawQuery: Record<string, string>,
    @Req() req: Request,
  ) {
    const parsed = leaderboardQuerySchema.safeParse(rawQuery);
    if (!parsed.success) {
      return { entries: [], currentUser: null, total: 0 };
    }

    const query = parsed.data;
    const userId = (req as unknown as AuthenticatedRequest).userId ?? undefined;

    return this.leaderboardService.getLeaderboard(query, userId);
  }
}
