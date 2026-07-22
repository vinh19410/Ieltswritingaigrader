import { Injectable, Inject, InternalServerErrorException, Logger, NotFoundException } from '@nestjs/common';
import { Db, ObjectId } from 'mongodb';
import OpenAI from 'openai';
import { ConfigService } from '@nestjs/config';
import { MONGO_DB } from '../database/database.constants';
import { createGradingOpenAiClient } from './grading-openai-runtime';
import { buildFullEssayRewritePrompt } from './grading-rewrite-prompt-builder';
import {
  improvedEssayCollocationsCacheSchema,
  prepareImprovedEssayCollocationsForRewrite,
  splitImprovedEssayParagraphs,
  type GradingRewriteResponse,
} from '@writebuddy/contracts';
import type { EssaySubmission } from '@writebuddy/contracts';
import {
  calculateUpgradedOverallBand,
  clampUpgradedBandsToFloor,
  extractOriginalBandsFromGrading,
  hasHalfBandCriteria,
  isPositiveRewriteWordCount,
  isUpgradedBands,
} from './grading-rewrite-score-metadata';
import { parseGeneratedRewriteResponse } from './grading-generated-rewrite-response';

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
    return this.generateFullEssayRewriteAttempt(userId, submissionId, true);
  }

  private async generateFullEssayRewriteAttempt(
    userId: string,
    submissionId: string,
    retryOnPersistenceConflict: boolean,
  ): Promise<GradingRewriteResponse> {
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

    let legacyCachedRewrite: GradingRewriteResponse | null = null;

    const cachedParagraphs = typeof grading.fullEssayRewrite === 'string'
      ? splitImprovedEssayParagraphs(grading.fullEssayRewrite)
      : null;

    const parsedCachedCollocations = grading.fullEssayRewrite && cachedParagraphs
      ? improvedEssayCollocationsCacheSchema.safeParse(grading.improvedEssayCollocations)
      : null;

    if (grading.fullEssayRewrite && cachedParagraphs && parsedCachedCollocations?.success) {
      const preparedCache = prepareImprovedEssayCollocationsForRewrite(
        grading.fullEssayRewrite,
        parsedCachedCollocations.data,
      );
      const hasCompleteScoreMetadata =
        isUpgradedBands(grading.upgradedBands) &&
        isPositiveRewriteWordCount(grading.wordCount);

      if (preparedCache.collocations.length === 10 && preparedCache.missingPhrases.length === 0) {
        if (!hasCompleteScoreMetadata) {
          this.logger.warn(`Regenerating cached rewrite for submission ${submissionId} because score metadata is incomplete`);
          legacyCachedRewrite = {
            fullEssayRewrite: grading.fullEssayRewrite,
            topicCollocations: preparedCache.collocations,
          };
        } else {
          const originalBands = extractOriginalBandsFromGrading(grading);
          const preserveLegacyScores = hasHalfBandCriteria(grading.upgradedBands);
          const clampedBands = originalBands && !preserveLegacyScores
            ? clampUpgradedBandsToFloor(grading.upgradedBands, originalBands)
            : grading.upgradedBands;
          const upgradedOverallBand = calculateUpgradedOverallBand(clampedBands);
          const cacheUpdates: Record<string, unknown> = {};

          if (preparedCache.changed) {
            cacheUpdates.improvedEssayCollocations = preparedCache.collocations;
          }

          if (!preserveLegacyScores && (
            clampedBands.taskResponse !== grading.upgradedBands.taskResponse ||
            clampedBands.coherenceCohesion !== grading.upgradedBands.coherenceCohesion ||
            clampedBands.lexicalResource !== grading.upgradedBands.lexicalResource ||
            clampedBands.grammaticalRange !== grading.upgradedBands.grammaticalRange
          )) {
            cacheUpdates.upgradedBands = clampedBands;
          }

          if (!preserveLegacyScores && upgradedOverallBand !== grading.upgradedOverallBand) {
            cacheUpdates.upgradedOverallBand = upgradedOverallBand;
          }

          if (Object.keys(cacheUpdates).length > 0) {
            await this.db.collection('grading_results').updateOne(
              { essayId },
              { $set: cacheUpdates },
            );
          }

          return {
            fullEssayRewrite: grading.fullEssayRewrite,
            topicCollocations: preparedCache.collocations,
            upgradedBands: clampedBands,
            upgradedOverallBand,
            wordCount: grading.wordCount,
          };
        }
      }

      if (preparedCache.collocations.length !== 10 || preparedCache.missingPhrases.length > 0) {
        this.logger.warn(
          `Ignoring invalid cached rewrite collocations for submission ${submissionId}: missingCount=${preparedCache.missingPhrases.length}, count=${preparedCache.collocations.length}`,
        );
      }
    } else if (grading.fullEssayRewrite && cachedParagraphs && parsedCachedCollocations && !parsedCachedCollocations.success) {
      this.logger.warn(`Ignoring malformed cached rewrite collocations for submission ${submissionId}`);
    } else if (grading.fullEssayRewrite && !cachedParagraphs) {
      this.logger.warn(`Ignoring structurally invalid cached rewrite for submission ${submissionId}`);
    }

    const essaySubmission: EssaySubmission = {
      content: essay.content,
      question: essay.question,
      task: essay.task,
      type: essay.type,
      ...(essay.questionId && { questionId: essay.questionId }),
    };

    const originalBands = extractOriginalBandsFromGrading(grading);

    const { system, user } = buildFullEssayRewritePrompt(essaySubmission, originalBands);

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
      const fallback = this.getLegacyCachedRewriteFallback(
        legacyCachedRewrite,
        'OpenAI rewrite metadata backfill failed',
        err,
      );
      if (fallback) return fallback;

      this.logger.error('OpenAI rewrite generation failed', err);
      throw new InternalServerErrorException('Essay rewrite generation failed. Please try again later.');
    }

    const generatedRewrite = parseGeneratedRewriteResponse(aiText, essaySubmission.task, originalBands);
    if (!generatedRewrite.ok) {
      const fallback = this.getLegacyCachedRewriteFallback(
        legacyCachedRewrite,
        `OpenAI rewrite metadata backfill failed validation: ${generatedRewrite.reason}`,
      );
      if (fallback) return fallback;

      this.logger.error(generatedRewrite.reason);
      throw new InternalServerErrorException('Essay rewrite generation failed. Please try again later.');
    }

    const { fullEssayRewrite, topicCollocations, upgradedBands, upgradedOverallBand, wordCount } = generatedRewrite.data;

    const hasObservedRewrite = Object.prototype.hasOwnProperty.call(grading, 'fullEssayRewrite');
    const rewriteUpdateFilter = hasObservedRewrite
      ? { essayId, fullEssayRewrite: grading.fullEssayRewrite }
      : { essayId, fullEssayRewrite: { $exists: false } };

    const updateResult = await this.db.collection('grading_results').updateOne(
      rewriteUpdateFilter,
      {
        $set: {
          fullEssayRewrite,
          improvedEssayCollocations: topicCollocations,
          upgradedBands,
          upgradedOverallBand,
          wordCount,
        },
      },
    );

    if (updateResult.matchedCount === 0) {
      if (retryOnPersistenceConflict) {
        this.logger.warn(`Rewrite persistence conflict for submission ${submissionId}; returning stored winner`);
        return this.generateFullEssayRewriteAttempt(userId, submissionId, false);
      }

      this.logger.error(`Rewrite persistence conflict could not resolve for submission ${submissionId}`);
      throw new InternalServerErrorException('Essay rewrite generation failed. Please try again later.');
    }

    return {
      fullEssayRewrite,
      topicCollocations,
      upgradedBands,
      upgradedOverallBand,
      wordCount,
    };
  }

  private getLegacyCachedRewriteFallback(
    legacyCachedRewrite: GradingRewriteResponse | null,
    reason: string,
    detail?: unknown,
  ): GradingRewriteResponse | null {
    if (!legacyCachedRewrite) return null;

    const detailText = detail instanceof Error ? detail.message : undefined;
    this.logger.warn(
      detailText
        ? `${reason}; serving cached legacy rewrite instead: ${detailText}`
        : `${reason}; serving cached legacy rewrite instead`,
    );
    return legacyCachedRewrite;
  }
}
