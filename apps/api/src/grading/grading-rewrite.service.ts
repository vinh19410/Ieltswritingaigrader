import { Injectable, Inject, Logger, NotFoundException } from '@nestjs/common';
import { Db, ObjectId } from 'mongodb';
import OpenAI from 'openai';
import { ConfigService } from '@nestjs/config';
import { MONGO_DB } from '../database/database.constants';
import { createGradingOpenAiClient, resolveVisionRuntime } from './grading-openai-runtime';
import { resolveLearningContentRuntime } from '../writing-questions/learning-content-openai-runtime';
import { type GradingRewriteResponse } from '@writebuddy/contracts';
import type { EssaySubmission } from '@writebuddy/contracts';
import { extractOriginalBandsFromGrading } from './grading-rewrite-score-metadata';
import type { GeneratedRewriteResponse } from './grading-generated-rewrite-response';
import { AiUsageLogService } from '../ai-usage-log/ai-usage-log.service';
import { IELTS_WRITING_FRAMEWORK_VERSION } from '../ielts-writing-framework/ielts-writing-framework';
import {
  ValidatedWritingGenerationError,
} from '../ielts-writing-framework/validated-writing-generation';
import { resolveGradingRewriteCache } from './grading-rewrite-cache';
import { generateValidatedGradingRewrite } from './grading-rewrite-generation';
import { resolveGradingRewriteSource } from './grading-rewrite-source';
import { RewriteGenerationException } from './grading-rewrite-error';
import type { SavedEssaySubmission } from './grading-question-source-identity';
import {
  resolveQuestionVisualContentIdentity,
  type QuestionVisualContentResolver,
} from './question-visual-content-identity';

@Injectable()
export class GradingRewriteService {
  private readonly openai: OpenAI;
  private readonly visionOpenai: OpenAI;
  private readonly model: string;
  private readonly visionModel: string;
  private readonly textBaseURL: string | undefined;
  private readonly logger = new Logger(GradingRewriteService.name);
  private readonly inFlight = new Map<string, Promise<GradingRewriteResponse>>();
  private readonly resolveQuestionVisualContent: QuestionVisualContentResolver = resolveQuestionVisualContentIdentity;

  constructor(
    @Inject(MONGO_DB) private readonly db: Db,
    private readonly configService: ConfigService,
    private readonly aiUsageLogService: AiUsageLogService,
  ) {
    const textRuntime = resolveLearningContentRuntime(this.configService);
    const visionRuntime = resolveVisionRuntime(this.configService);
    this.model = textRuntime.model;
    this.textBaseURL = textRuntime.baseURL;
    this.openai = createGradingOpenAiClient({ apiKey: textRuntime.apiKey, baseURL: textRuntime.baseURL });
    this.visionModel = visionRuntime.model;
    this.visionOpenai = createGradingOpenAiClient({
      apiKey: visionRuntime.apiKey,
      baseURL: visionRuntime.baseURL,
    });
  }

  async generateFullEssayRewrite(userId: string, submissionId: string): Promise<GradingRewriteResponse> {
    const key = `${userId}:${submissionId}`;
    const existing = this.inFlight.get(key);
    if (existing) return existing;

    const promise = this.generateFullEssayRewriteAttempt(userId, submissionId)
      .finally(() => this.inFlight.delete(key));
    this.inFlight.set(key, promise);
    return promise;
  }

  private async generateFullEssayRewriteAttempt(
    userId: string,
    submissionId: string,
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

    const cache = resolveGradingRewriteCache(grading);
    cache.warnings.forEach((warning) => this.logger.warn(`${warning} for submission ${submissionId}`));
    if (cache.response) {
      if (Object.keys(cache.updates).length > 0) {
        await this.db.collection('grading_results').updateOne({ essayId }, { $set: cache.updates });
      }
      return cache.response;
    }
    const legacyCachedRewrite = cache.legacyFallback;

    const essaySubmission: SavedEssaySubmission = {
      content: essay.content,
      question: essay.question,
      task: essay.task,
      type: essay.type,
      ...(essay.questionId && { questionId: essay.questionId }),
      ...(typeof essay.questionSourceHash === 'string' && { questionSourceHash: essay.questionSourceHash }),
    };

    const originalBands = extractOriginalBandsFromGrading(grading);
    const rewriteSource = await resolveGradingRewriteSource({
      configService: this.configService,
      db: this.db,
      essay: essaySubmission,
      resolveVisualContent: this.resolveQuestionVisualContent,
    });
    let generatedRewrite: GeneratedRewriteResponse;
    try {
      const hasVisual = Boolean(rewriteSource.imageUrl);
      generatedRewrite = await generateValidatedGradingRewrite({
        aiUsageLogService: this.aiUsageLogService,
        essayId,
        essaySubmission,
        model: hasVisual ? this.visionModel : this.model,
        openai: hasVisual ? this.visionOpenai : this.openai,
        originalBands,
        rewriteSource,
        userId,
        providerBaseURL: this.textBaseURL,
        // Feed the rewrite the Task 2 feedback already persisted at grading time so the new essay
        // realizes the same sentence corrections and reasoning chains. Guarded so Task 1 and legacy
        // grading docs missing these fields simply pass undefined and keep the prior behaviour.
        ...(Array.isArray(grading.sentenceCorrections) && { sentenceCorrections: grading.sentenceCorrections }),
        ...(Array.isArray(grading.logicAnalysis) && { logicAnalysis: grading.logicAnalysis }),
      });
    } catch (err) {
      if (legacyCachedRewrite) {
        const detail = err instanceof Error ? `: ${err.message}` : '';
        this.logger.warn(`OpenAI rewrite metadata backfill failed; serving cached legacy rewrite instead${detail}`);
        return legacyCachedRewrite;
      }

      this.logger.error('OpenAI rewrite generation failed', err);
      throw new RewriteGenerationException(
        'Essay rewrite generation failed. Please try again later.',
        err instanceof ValidatedWritingGenerationError ? err.providerStarted : true,
      );
    }

    const { fullEssayRewrite, topicCollocations, upgradedBands, upgradedOverallBand, wordCount } = generatedRewrite;

    const hasObservedRewrite = Object.prototype.hasOwnProperty.call(grading, 'fullEssayRewrite');
    const rewriteUpdateFilter = hasObservedRewrite
      ? { essayId, fullEssayRewrite: grading.fullEssayRewrite }
      : { essayId, fullEssayRewrite: { $exists: false } };

    let updateResult;
    try {
      updateResult = await this.db.collection('grading_results').updateOne(
        rewriteUpdateFilter,
        {
          $set: {
            fullEssayRewrite,
            improvedEssayCollocations: topicCollocations,
            upgradedBands,
            upgradedOverallBand,
            wordCount,
            rewriteFrameworkVersion: IELTS_WRITING_FRAMEWORK_VERSION,
            rewriteSourceCompleteness: rewriteSource.sourceCompleteness,
            ...(rewriteSource.sourceHash ? { rewriteSourceHash: rewriteSource.sourceHash } : {}),
          },
        },
      );
    } catch (error) {
      throw new RewriteGenerationException(
        'Essay rewrite generation failed. Please try again later.',
        true,
        { cause: error },
      );
    }

    if (updateResult.matchedCount === 0) {
      this.logger.warn(`Rewrite persistence conflict for submission ${submissionId}; returning stored winner`);
      return this.readPersistedRewriteWinner(essayId, submissionId);
    }

    return {
      fullEssayRewrite,
      topicCollocations,
      upgradedBands,
      upgradedOverallBand,
      wordCount,
    };
  }

  private async readPersistedRewriteWinner(
    essayId: ObjectId,
    submissionId: string,
  ): Promise<GradingRewriteResponse> {
    try {
      const winner = await this.db.collection('grading_results').findOne({ essayId });
      if (!winner) throw new Error('Persisted rewrite winner was not found');

      const cache = resolveGradingRewriteCache(winner);
      cache.warnings.forEach((warning) => this.logger.warn(`${warning} for conflict winner ${submissionId}`));
      const response = cache.response ?? cache.legacyFallback;
      if (!response) throw new Error('Persisted rewrite winner was invalid');
      return response;
    } catch (error) {
      this.logger.error(`Rewrite persistence conflict could not resolve for submission ${submissionId}`, error);
      throw new RewriteGenerationException(
        'Essay rewrite generation failed. Please try again later.',
        true,
        { cause: error },
      );
    }
  }

}
