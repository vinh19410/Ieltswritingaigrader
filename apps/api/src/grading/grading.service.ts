import { Injectable, Inject, InternalServerErrorException, Logger } from '@nestjs/common';
import { Db } from 'mongodb';
import OpenAI from 'openai';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { MONGO_DB } from '../database/database.constants';
import {
  type GradingRequest,
  type GradingResponse,
  gradingResponseSchema,
} from '@writebuddy/contracts';
import { buildGradingPrompt } from './grading-prompt-builder';
import { AiUsageLogService } from '../ai-usage-log/ai-usage-log.service';

@Injectable()
export class GradingService {
  private readonly openai: OpenAI;
  private readonly model: string;
  private readonly logger = new Logger(GradingService.name);

  constructor(
    @Inject(MONGO_DB) private readonly db: Db,
    private readonly configService: ConfigService,
    private readonly aiUsageLogService: AiUsageLogService,
    private readonly eventEmitter: EventEmitter2,
  ) {
    const apiKey = this.configService.get<string>('OPENAI_API_KEY');
    if (!apiKey) {
      throw new Error('OPENAI_API_KEY environment variable is required');
    }
    const baseURL = this.configService.get<string>('OPENAI_BASE_URL');
    this.model = this.configService.get<string>('OPENAI_MODEL', 'gpt-4o-mini');
    // 13s * 2 retry attempts = 26s max, stays under Render's 30s HTTP gateway timeout
    this.openai = new OpenAI({ apiKey, baseURL, timeout: 13_000 });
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
    const maxAttempts = 2;
    let lastErr: unknown;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const response = await this.openai.chat.completions.create({
          model: this.model,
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
          model: this.model,
          promptTokens: response.usage?.prompt_tokens ?? 0,
          completionTokens: response.usage?.completion_tokens ?? 0,
          totalTokens: response.usage?.total_tokens ?? 0,
          latencyMs,
          success: true,
        });
        lastErr = null;
        break;
      } catch (err) {
        lastErr = err;
        const isRetryable =
          err instanceof Error &&
          (err.message.includes('timeout') ||
            err.message.includes('5') ||
            ('status' in err && typeof (err as { status: unknown }).status === 'number' && (err as { status: number }).status >= 500));
        if (!isRetryable || attempt === maxAttempts) {
          const latencyMs = Date.now() - startTime;
          this.aiUsageLogService.logUsage({
            userId,
            type: 'grading',
            referenceId: essayId,
            model: this.model,
            promptTokens: 0,
            completionTokens: 0,
            totalTokens: 0,
            latencyMs,
            success: false,
            error: err instanceof Error ? err.message : String(err),
          });
          this.logger.error(`OpenAI grading failed after ${attempt} attempt(s)`, err);
          throw new InternalServerErrorException('Essay grading failed. Please try again later.');
        }
        this.logger.warn(`OpenAI attempt ${attempt} failed, retrying...`);
      }
    }

    if (lastErr || !aiText!) {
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
      task: essay.task,
      overallBand: gradingResult.overallBand,
      taskResponse: gradingResult.taskResponse,
      coherenceCohesion: gradingResult.coherenceCohesion,
      lexicalResource: gradingResult.lexicalResource,
      grammaticalRange: gradingResult.grammaticalRange,
      errors: gradingResult.errors,
      model: this.model,
      gradedAt: new Date(),
    });

    this.eventEmitter.emit('grading.completed', { userId });

    return gradingResult;
  }
}
