import { Injectable, Inject, InternalServerErrorException, Logger } from '@nestjs/common';
import { Db } from 'mongodb';
import OpenAI from 'openai';
import { ConfigService } from '@nestjs/config';
import { MONGO_DB } from '../database/database.constants';
import {
  type VocabularyDirection,
  type VocabularyLookupResponse,
  vocabularyResultSchema,
} from '@writebuddy/contracts';
import { buildVocabularyPrompt } from './vocabulary-prompt-builder';
import { AiUsageLogService } from '../ai-usage-log/ai-usage-log.service';

@Injectable()
export class VocabularyService {
  private readonly openai: OpenAI;
  private readonly logger = new Logger(VocabularyService.name);

  constructor(
    @Inject(MONGO_DB) private readonly db: Db,
    private readonly configService: ConfigService,
    private readonly aiUsageLogService: AiUsageLogService,
  ) {
    const apiKey = this.configService.get<string>('OPENAI_API_KEY');
    if (!apiKey) {
      throw new Error('OPENAI_API_KEY environment variable is required');
    }
    this.openai = new OpenAI({ apiKey, timeout: 25_000 });
  }

  async lookup(word: string, direction: VocabularyDirection): Promise<VocabularyLookupResponse> {
    const normalizedWord = word.trim().toLowerCase();
    const collection = this.db.collection('vocabulary_cache');

    const cached = await collection.findOne({ word: normalizedWord, direction });
    if (cached) {
      const { _id, createdAt, ...result } = cached;
      return { cached: true, result: result as any };
    }

    const { system, user } = buildVocabularyPrompt(normalizedWord, direction);

    let aiText = '';
    const startTime = Date.now();
    const maxAttempts = 2;
    let lastErr: unknown;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const response = await this.openai.chat.completions.create({
          model: 'gpt-5.4-mini',
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: user },
          ],
          response_format: { type: 'json_object' },
          max_completion_tokens: 1024,
        });
        const latencyMs = Date.now() - startTime;
        aiText = response.choices[0]?.message?.content ?? '';

        this.aiUsageLogService.logUsage({
          userId: 'system',
          type: 'vocabulary',
          model: 'gpt-5.4-mini',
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
            ('status' in err && typeof (err as { status: unknown }).status === 'number' && (err as { status: number }).status >= 500));
        if (!isRetryable || attempt === maxAttempts) {
          const latencyMs = Date.now() - startTime;
          this.aiUsageLogService.logUsage({
            userId: 'system',
            type: 'vocabulary',
            model: 'gpt-5.4-mini',
            promptTokens: 0,
            completionTokens: 0,
            totalTokens: 0,
            latencyMs,
            success: false,
            error: err instanceof Error ? err.message : String(err),
          });
          this.logger.error(`OpenAI vocabulary lookup failed after ${attempt} attempt(s)`, err);
          throw new InternalServerErrorException('Vocabulary lookup failed. Please try again later.');
        }
        this.logger.warn(`OpenAI attempt ${attempt} failed, retrying...`);
      }
    }

    if (lastErr || !aiText) {
      throw new InternalServerErrorException('Vocabulary lookup failed. Please try again later.');
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(aiText);
    } catch {
      this.logger.error(`Failed to parse AI response as JSON: ${aiText.slice(0, 200)}`);
      throw new InternalServerErrorException('Vocabulary lookup failed. Please try again later.');
    }

    const validated = vocabularyResultSchema.safeParse(parsed);
    if (!validated.success) {
      this.logger.error(`AI response validation failed: ${validated.error.message}`);
      throw new InternalServerErrorException('Vocabulary lookup failed. Please try again later.');
    }

    const result = validated.data;

    try {
      await collection.insertOne({ ...result, createdAt: new Date() });
    } catch (err: any) {
      if (err?.code === 11000) {
        const existing = await collection.findOne({ word: normalizedWord, direction });
        if (existing) {
          const { _id, createdAt, ...existingResult } = existing;
          return { cached: true, result: existingResult as any };
        }
      }
      throw err;
    }

    return { cached: false, result };
  }
}
