import { Injectable, Inject, InternalServerErrorException, Logger } from '@nestjs/common';
import { Db } from 'mongodb';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';
import { MONGO_DB } from '../database/database.constants';
import { UserSettingsService } from '../user-settings/user-settings.service';
import { AiUsageLogService } from '../ai-usage-log/ai-usage-log.service';
import { entryTestResponseSchema, type EntryTestResponse, type OnboardingStatus } from '@writebuddy/contracts';
import { resolveSharedOpenAiModel } from '../grading/grading-openai-runtime';
import { buildEntryTestPrompt } from './entry-test-prompt-builder';

@Injectable()
export class OnboardingService {
  private readonly openai: OpenAI;
  private readonly model: string;
  private readonly logger = new Logger(OnboardingService.name);

  constructor(
    @Inject(MONGO_DB) private readonly db: Db,
    private readonly configService: ConfigService,
    private readonly userSettingsService: UserSettingsService,
    private readonly aiUsageLogService: AiUsageLogService,
  ) {
    const apiKey = this.configService.get<string>('OPENAI_API_KEY');
    if (!apiKey) {
      throw new Error('OPENAI_API_KEY environment variable is required');
    }
    const baseURL = this.configService.get<string>('OPENAI_BASE_URL');
    this.model = resolveSharedOpenAiModel(this.configService);
    this.openai = new OpenAI({ apiKey, baseURL, timeout: 25_000 });
  }

  async getStatus(userId: string): Promise<OnboardingStatus> {
    const settings = await this.userSettingsService.getSettings(userId);
    return {
      completed: settings.onboardingCompleted,
      currentBand: settings.currentBand,
      targetBand: settings.targetBand,
    };
  }

  async completeOnboarding(
    userId: string,
    data: { currentBand: number; targetBand: number; source: 'manual' | 'entry-test' },
  ): Promise<void> {
    await this.db.collection('user_settings').updateOne(
      { userId },
      {
        $set: {
          currentBand: data.currentBand,
          targetBand: data.targetBand,
          onboardingCompleted: true,
          onboardingSource: data.source,
          onboardingCompletedAt: new Date(),
          updatedAt: new Date(),
        },
      },
      { upsert: true },
    );
  }

  async skipOnboarding(userId: string): Promise<void> {
    await this.db.collection('user_settings').updateOne(
      { userId },
      {
        $set: {
          onboardingCompleted: true,
          onboardingSkipped: true,
          updatedAt: new Date(),
        },
      },
      { upsert: true },
    );
  }

  async gradeEntryTest(content: string, userId: string): Promise<EntryTestResponse> {
    const { system, user } = buildEntryTestPrompt(content);

    let aiText: string;
    const startTime = Date.now();
    try {
      const response = await this.openai.chat.completions.create({
        model: this.model,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
        response_format: { type: 'json_object' },
        // OPENAI_MODEL is a reasoning model (gpt-6-luna): reasoning tokens count
        // against this budget, so headroom over the pre-reasoning 512 avoids empty output.
        max_completion_tokens: 6000,
      });
      const latencyMs = Date.now() - startTime;
      aiText = response.choices[0]?.message?.content ?? '';

      this.aiUsageLogService.logUsage({
        userId,
        type: 'entry-test',
        model: this.model,
        promptTokens: response.usage?.prompt_tokens ?? 0,
        completionTokens: response.usage?.completion_tokens ?? 0,
        totalTokens: response.usage?.total_tokens ?? 0,
        latencyMs,
        success: true,
      });
    } catch (err) {
      const latencyMs = Date.now() - startTime;
      this.aiUsageLogService.logUsage({
        userId,
        type: 'entry-test',
        model: this.model,
        promptTokens: 0,
        completionTokens: 0,
        totalTokens: 0,
        latencyMs,
        success: false,
        error: err instanceof Error ? err.message : String(err),
      });
      this.logger.error('Entry test grading failed', err);
      throw new InternalServerErrorException('Entry test grading failed. Please try again later.');
    }

    if (!aiText) {
      throw new InternalServerErrorException('Entry test grading failed. Please try again later.');
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(aiText);
    } catch {
      this.logger.error(`Failed to parse entry test AI response: ${aiText.slice(0, 200)}`);
      throw new InternalServerErrorException('Entry test grading failed. Please try again later.');
    }

    const validated = entryTestResponseSchema.safeParse(parsed);
    if (!validated.success) {
      this.logger.error(`Entry test response validation failed: ${validated.error.message}`);
      throw new InternalServerErrorException('Entry test grading failed. Please try again later.');
    }

    validated.data.estimatedBand = this.applyEntryTestDeduction(validated.data.estimatedBand);

    return validated.data;
  }

  private applyEntryTestDeduction(rawBand: number): number {
    const deduction = rawBand > 6.0 ? 1.0 : 0.5;
    const adjusted = rawBand - deduction;
    const floored = Math.max(4.0, adjusted);
    return Math.round(floored * 2) / 2;
  }
}
