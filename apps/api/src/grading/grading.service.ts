import { Injectable, Inject, InternalServerErrorException, Logger } from '@nestjs/common';
import { Db } from 'mongodb';
import OpenAI from 'openai';
import { ConfigService } from '@nestjs/config';
import { MONGO_DB } from '../database/database.constants';
import {
  type GradingRequest,
  type GradingResponse,
  gradingResponseSchema,
} from '@ielts-writing-ai-grader/contracts';
import { buildGradingPrompt } from './grading-prompt-builder';
import { AiUsageLogService } from '../ai-usage-log/ai-usage-log.service';
import { DrillsService } from '../drills/drills.service';

@Injectable()
export class GradingService {
  private readonly openai: OpenAI;
  private readonly logger = new Logger(GradingService.name);

  constructor(
    @Inject(MONGO_DB) private readonly db: Db,
    private readonly configService: ConfigService,
    private readonly aiUsageLogService: AiUsageLogService,
    private readonly drillsService: DrillsService,
  ) {
    const apiKey = this.configService.get<string>('OPENAI_API_KEY');
    if (!apiKey) {
      throw new Error('OPENAI_API_KEY environment variable is required');
    }
    this.openai = new OpenAI({ apiKey, timeout: 25_000 });
  }

  async gradeEssay(request: GradingRequest, userId: string): Promise<GradingResponse> {
    const { essay } = request;
    const wordCount = essay.content.split(/\s+/).filter((w) => w.length > 0).length;

    const essayDoc = {
      userId,
      content: essay.content,
      question: essay.question,
      task: essay.task,
      type: essay.type,
      ...(essay.questionId && { questionId: essay.questionId }),
      wordCount,
      submittedAt: new Date(),
    };
    const { insertedId: essayId } = await this.db.collection('essays').insertOne(essayDoc);

    const { system, user } = buildGradingPrompt(essay.task, essay.type, essay.question, essay.content);

    let aiText: string;
    const startTime = Date.now();
    try {
      const response = await this.openai.chat.completions.create({
        model: 'gpt-5.4-mini',
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
        response_format: { type: 'json_object' },
        max_completion_tokens: 3072,
      });
      const latencyMs = Date.now() - startTime;
      aiText = response.choices[0]?.message?.content ?? '';

      this.aiUsageLogService.logUsage({
        userId,
        type: 'grading',
        referenceId: essayId,
        model: 'gpt-5.4-mini',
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
        type: 'grading',
        referenceId: essayId,
        model: 'gpt-5.4-mini',
        promptTokens: 0,
        completionTokens: 0,
        totalTokens: 0,
        latencyMs,
        success: false,
        error: err instanceof Error ? err.message : String(err),
      });
      this.logger.error('OpenAI grading request failed', err);
      throw new InternalServerErrorException('Essay grading failed. Please try again later.');
    }

    if (!aiText) {
      throw new InternalServerErrorException('Essay grading failed. Please try again later.');
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(aiText);
    } catch {
      this.logger.error(`Failed to parse AI response as JSON: ${aiText.slice(0, 200)}`);
      throw new InternalServerErrorException('Essay grading failed. Please try again later.');
    }

    const validated = gradingResponseSchema.omit({ essay: true }).safeParse(parsed);
    if (!validated.success) {
      this.logger.error(`AI response validation failed: ${validated.error.message}`);
      throw new InternalServerErrorException('Essay grading failed. Please try again later.');
    }

    const gradingResult: GradingResponse = { ...validated.data, essay };

    await this.db.collection('grading_results').insertOne({
      userId,
      essayId,
      overallBand: gradingResult.overallBand,
      taskResponse: gradingResult.taskResponse,
      coherenceCohesion: gradingResult.coherenceCohesion,
      lexicalResource: gradingResult.lexicalResource,
      grammaticalRange: gradingResult.grammaticalRange,
      errors: gradingResult.errors,
      model: 'gpt-5.4-mini',
      gradedAt: new Date(),
    });

    // Fire-and-forget: auto-generate drills if category has insufficient questions
    if (gradingResult.errors.length > 0) {
      this.triggerDrillGeneration(gradingResult.errors, userId, essayId.toHexString());
    }

    return gradingResult;
  }

  private triggerDrillGeneration(
    errors: GradingResponse['errors'],
    userId: string,
    submissionId: string,
  ): void {
    const MIN_DRILLS_PER_CATEGORY = 10;

    Promise.resolve().then(async () => {
      try {
        const categoriesNeedingDrills: typeof errors = [];

        for (const error of errors) {
          const count = await this.drillsService.countByCategory(error.category);
          if (count < MIN_DRILLS_PER_CATEGORY) {
            categoriesNeedingDrills.push(error);
          }
        }

        if (categoriesNeedingDrills.length === 0) return;

        await this.drillsService.generateDrills(
          { errors: categoriesNeedingDrills, difficulty: 3, submissionId },
          userId,
        );
        this.logger.log(`Auto-generated drills for ${categoriesNeedingDrills.length} categories`);
      } catch (err) {
        this.logger.warn('Auto drill generation failed (non-blocking)', err);
      }
    });
  }
}
