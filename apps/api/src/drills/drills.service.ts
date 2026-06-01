import { Injectable, Inject, Logger } from '@nestjs/common';
import { Db, ObjectId } from 'mongodb';
import OpenAI from 'openai';
import { ConfigService } from '@nestjs/config';
import { MONGO_DB } from '../database/database.constants';
import {
  type GenerateDrillsRequest,
  type DrillQuestion,
  drillQuestionSchema,
  type DrillType,
} from '@ielts-writing-ai-grader/contracts';
import { buildDrillGenerationPrompt } from './drill-prompt-builder';
import { AiUsageLogService } from '../ai-usage-log/ai-usage-log.service';

@Injectable()
export class DrillsService {
  private readonly openai: OpenAI;
  private readonly logger = new Logger(DrillsService.name);

  constructor(
    @Inject(MONGO_DB) private readonly db: Db,
    private readonly configService: ConfigService,
    private readonly aiUsageLogService: AiUsageLogService,
  ) {
    const apiKey = this.configService.get<string>('OPENAI_API_KEY');
    if (!apiKey) {
      throw new Error('OPENAI_API_KEY environment variable is required');
    }
    this.openai = new OpenAI({ apiKey, timeout: 30_000 });
  }

  async generateDrills(request: GenerateDrillsRequest, userId: string): Promise<string[]> {
    const allInsertedIds: string[] = [];
    const types: DrillType[] = ['mcq', 'fill_blank', 'error_correction'];

    for (const error of request.errors) {
      const { system, user } = buildDrillGenerationPrompt(
        error.category,
        error.examples,
        request.difficulty,
        types,
      );

      const startTime = Date.now();
      let aiText = '';

      try {
        const response = await this.openai.chat.completions.create({
          model: 'gpt-5.4-mini',
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: user },
          ],
          response_format: { type: 'json_object' },
          max_completion_tokens: 2048,
        });
        const latencyMs = Date.now() - startTime;
        aiText = response.choices[0]?.message?.content ?? '';

        this.aiUsageLogService.logUsage({
          userId,
          type: 'drill_generation',
          referenceId: new ObjectId(),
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
          type: 'drill_generation',
          referenceId: new ObjectId(),
          model: 'gpt-5.4-mini',
          promptTokens: 0,
          completionTokens: 0,
          totalTokens: 0,
          latencyMs,
          success: false,
          error: err instanceof Error ? err.message : String(err),
        });
        this.logger.error(`Drill generation failed for category "${error.category}"`, err);
        continue;
      }

      if (!aiText) continue;

      let parsed: unknown;
      try {
        parsed = JSON.parse(aiText);
      } catch {
        this.logger.error(`Failed to parse drill AI response: ${aiText.slice(0, 200)}`);
        continue;
      }

      const rawQuestions = (parsed as { questions?: unknown[] }).questions;
      if (!Array.isArray(rawQuestions)) continue;

      const validQuestions: DrillQuestion[] = [];
      for (const raw of rawQuestions) {
        const result = drillQuestionSchema.omit({ _id: true, createdAt: true }).safeParse(raw);
        if (result.success) {
          validQuestions.push(result.data as DrillQuestion);
        } else {
          this.logger.warn(`Invalid drill question skipped: ${result.error.message}`);
        }
      }

      if (validQuestions.length === 0) continue;

      const docs = validQuestions.map((q) => {
        const { _id, ...rest } = q;
        return {
          ...rest,
          sourceUserId: userId,
          sourceSubmissionId: request.submissionId ?? null,
          isPublic: true,
          createdAt: new Date(),
        };
      });

      const { insertedIds } = await this.db.collection('drill_questions').insertMany(docs);
      allInsertedIds.push(...Object.values(insertedIds).map((id) => id.toHexString()));
    }

    return allInsertedIds;
  }

  async getDrills(
    filters: { category?: string; type?: DrillType; difficulty?: number },
    limit: number,
    skip: number,
  ) {
    const query: Record<string, unknown> = { isPublic: true };
    if (filters.category) query.category = filters.category;
    if (filters.type) query.type = filters.type;
    if (filters.difficulty) query.difficulty = filters.difficulty;

    return this.db
      .collection('drill_questions')
      .find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .toArray();
  }

  async getDrillById(questionId: string) {
    return this.db
      .collection('drill_questions')
      .findOne({ _id: new ObjectId(questionId) });
  }

  async countByCategory(category: string): Promise<number> {
    return this.db
      .collection('drill_questions')
      .countDocuments({ category, isPublic: true });
  }
}
