import {
  Controller,
  Post,
  Get,
  Param,
  Body,
  Query,
  HttpCode,
  HttpStatus,
  BadRequestException,
  NotFoundException,
  UseGuards,
} from '@nestjs/common';
import {
  generateDrillsRequestSchema,
  drillAnswerRequestSchema,
  type DrillType,
} from '@ielts-writing-ai-grader/contracts';
import { AuthGuard } from '../auth/auth.guard';
import { UserId } from '../auth/user-id.decorator';
import { DrillsService } from './drills.service';
import { DrillProgressService } from './drill-progress.service';
import { DrillGamificationService } from './drill-gamification.service';

@Controller('drills')
@UseGuards(AuthGuard)
export class DrillsController {
  constructor(
    private readonly drillsService: DrillsService,
    private readonly progressService: DrillProgressService,
    private readonly gamificationService: DrillGamificationService,
  ) {}

  @Post('generate')
  @HttpCode(HttpStatus.OK)
  async generateDrills(@Body() body: unknown, @UserId() userId: string) {
    const parsed = generateDrillsRequestSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        ok: false,
        message: 'Invalid generate drills request',
        issues: parsed.error.flatten(),
      });
    }
    const questionIds = await this.drillsService.generateDrills(parsed.data, userId);
    return { ok: true, questionIds, generatedCount: questionIds.length };
  }

  @Get()
  async getDrills(
    @Query('category') category?: string,
    @Query('type') type?: string,
    @Query('difficulty') difficulty?: string,
    @Query('limit') limit?: string,
    @Query('skip') skip?: string,
  ) {
    const filters: Record<string, unknown> = {};
    if (category) filters.category = category;
    if (type) filters.type = type as DrillType;
    if (difficulty) filters.difficulty = parseInt(difficulty, 10);

    const questions = await this.drillsService.getDrills(
      filters as { category?: string; type?: DrillType; difficulty?: number },
      Math.min(parseInt(limit ?? '10', 10), 50),
      parseInt(skip ?? '0', 10),
    );
    return { ok: true, questions };
  }

  @Get('stats')
  async getStats(@UserId() userId: string) {
    const stats = await this.gamificationService.getStats(userId);
    return { ok: true, stats };
  }

  @Get('leaderboard')
  async getLeaderboard(
    @Query('limit') limit?: string,
    @Query('skip') skip?: string,
  ) {
    const entries = await this.gamificationService.getLeaderboard(
      Math.min(parseInt(limit ?? '20', 10), 50),
      parseInt(skip ?? '0', 10),
    );
    return { ok: true, entries };
  }

  @Get('review-queue')
  async getReviewQueue(
    @UserId() userId: string,
    @Query('limit') limit?: string,
  ) {
    const questions = await this.progressService.getReviewQueue(
      userId,
      Math.min(parseInt(limit ?? '10', 10), 30),
    );
    return { ok: true, questions };
  }

  @Get(':id')
  async getDrillById(@Param('id') id: string) {
    const question = await this.drillsService.getDrillById(id);
    if (!question) throw new NotFoundException('Drill question not found');
    return { ok: true, question };
  }

  @Post(':id/answer')
  @HttpCode(HttpStatus.OK)
  async submitAnswer(
    @Param('id') id: string,
    @Body() body: unknown,
    @UserId() userId: string,
  ) {
    const parsed = drillAnswerRequestSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        ok: false,
        message: 'Invalid answer request',
        issues: parsed.error.flatten(),
      });
    }

    const result = await this.progressService.submitAnswer(
      userId,
      id,
      parsed.data.answer,
      parsed.data.timeTakenMs,
    );
    return { ok: true, ...result };
  }
}
