import { Injectable, Inject, InternalServerErrorException, Logger, NotFoundException } from '@nestjs/common';
import { Db, ObjectId } from 'mongodb';
import OpenAI from 'openai';
import { ConfigService } from '@nestjs/config';
import { MONGO_DB } from '../database/database.constants';
import { createGradingOpenAiClient } from './grading-openai-runtime';
import { buildFullEssayRewritePrompt } from './grading-rewrite-prompt-builder';
import {
  gradingRewriteResponseSchema,
  prepareImprovedEssayCollocationsForRewrite,
  type GradingRewriteResponse,
} from '@writebuddy/contracts';
import type { EssaySubmission } from '@writebuddy/contracts';

const REWRITE_MAX_COMPLETION_TOKENS = 3000;

@Injectable()
export class GradingRewriteService {
  private readonly openai: OpenAI;
  private readonly model: string;
  private readonly logger = new Logger(GradingRewriteService.name);

  constructor(
    @Inject(MONGO_DB) private readonly db: Db,
    private readonly configService: ConfigService,
  ) {
    const apiKey = this.configService.get<string>('OPENAI_API_KEY');
    if (!apiKey) {
      throw new Error('OPENAI_API_KEY environment variable is required');
    }
    const baseURL = this.configService.get<string>('OPENAI_BASE_URL');
    this.model = this.configService.get<string>('OPENAI_MODEL', 'gpt-4o-mini');
    this.openai = createGradingOpenAiClient({ apiKey, baseURL });
  }

  async generateFullEssayRewrite(userId: string, submissionId: string): Promise<GradingRewriteResponse> {
    if (!ObjectId.isValid(submissionId)) {
      throw new NotFoundException('Submission not found');
    }

    const essayId = new ObjectId(submissionId);
    const essay = await this.db.collection('essays').findOne({ _id: essayId, userId });
    if (!essay) {
      throw new NotFoundException('Submission not found');
    }

    const grading = await this.db.collection('grading_results').findOne({ essayId });
    if (!grading) {
      throw new NotFoundException('Submission not found');
    }

    if (grading.fullEssayRewrite && Array.isArray(grading.improvedEssayCollocations)) {
      const preparedCache = prepareImprovedEssayCollocationsForRewrite(
        grading.fullEssayRewrite,
        grading.improvedEssayCollocations,
      );

      if (preparedCache.collocations.length === 10 && preparedCache.missingPhrases.length === 0) {
        if (preparedCache.changed) {
          await this.db.collection('grading_results').updateOne(
            { essayId },
            { $set: { improvedEssayCollocations: preparedCache.collocations } },
          );
        }

        return {
          fullEssayRewrite: grading.fullEssayRewrite,
          topicCollocations: preparedCache.collocations,
        };
      }

      this.logger.warn(
        `Ignoring invalid cached rewrite collocations for submission ${submissionId}: missing=${preparedCache.missingPhrases.join(', ') || 'none'}, count=${preparedCache.collocations.length}`,
      );
    }

    const essaySubmission: EssaySubmission = {
      content: essay.content,
      question: essay.question,
      task: essay.task,
      type: essay.type,
      ...(essay.questionId && { questionId: essay.questionId }),
    };

    const { system, user } = buildFullEssayRewritePrompt(essaySubmission);

    let aiText = '';
    try {
      const response = await this.openai.chat.completions.create({
        model: this.model,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
        response_format: { type: 'json_object' },
        max_completion_tokens: REWRITE_MAX_COMPLETION_TOKENS,
      });
      aiText = response.choices[0]?.message?.content ?? '';
    } catch (err) {
      this.logger.error('OpenAI rewrite generation failed', err);
      throw new InternalServerErrorException('Essay rewrite generation failed. Please try again later.');
    }

    if (!aiText.trim()) {
      throw new InternalServerErrorException('Essay rewrite generation failed. Please try again later.');
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(aiText);
    } catch {
      this.logger.error(`Rewrite response was not valid JSON: chars=${aiText.length}`);
      throw new InternalServerErrorException('Essay rewrite generation failed. Please try again later.');
    }

    const validated = gradingRewriteResponseSchema.safeParse(parsed);
    if (!validated.success) {
      const issues = validated.error.issues
        .slice(0, 3)
        .map((i) => `${i.path.join('.') || '<root>'}: ${i.message}`)
        .join('; ');
      this.logger.error(`Rewrite response schema invalid: ${issues}`);
      throw new InternalServerErrorException('Essay rewrite generation failed. Please try again later.');
    }

    const { fullEssayRewrite } = validated.data;
    const preparedCollocations = prepareImprovedEssayCollocationsForRewrite(
      fullEssayRewrite,
      validated.data.topicCollocations,
    );

    if (preparedCollocations.missingPhrases.length > 0) {
      this.logger.error(
        `Rewrite response collocations did not match improved essay: ${preparedCollocations.missingPhrases.join(', ')}`,
      );
      throw new InternalServerErrorException('Essay rewrite generation failed. Please try again later.');
    }

    const rewriteUpdateFilter = grading.fullEssayRewrite || grading.improvedEssayCollocations
      ? { essayId }
      : { essayId, fullEssayRewrite: { $exists: false } };

    await this.db.collection('grading_results').updateOne(
      rewriteUpdateFilter,
      { $set: { fullEssayRewrite, improvedEssayCollocations: preparedCollocations.collocations } },
    );

    return { fullEssayRewrite, topicCollocations: preparedCollocations.collocations };
  }
}
