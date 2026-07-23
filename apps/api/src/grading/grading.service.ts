import { Injectable, Inject, InternalServerErrorException, Logger } from '@nestjs/common';
import { Db } from 'mongodb';
import OpenAI from 'openai';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { MONGO_DB } from '../database/database.constants';
import {
  alignGrammarErrorsToEssay,
  type EssaySubmission,
  type GradingRequest,
  type GradingResponse,
  generatedGradingResponseSchema,
} from '@writebuddy/contracts';
import { buildGradingPrompt } from './grading-prompt-builder';
import { AiUsageLogService } from '../ai-usage-log/ai-usage-log.service';
import { createGradingOpenAiClient, GRADING_OPENAI_MAX_ATTEMPTS } from './grading-openai-runtime';
import { dedupeAlignedGrammarErrors } from './grading-error-normalization';
import { buildWordCountWarning, sanitizeStrengthsSummary } from './word-count-warning';
import { calculateOverallBand } from './grading-band-scores';
import { resolveSubmittedQuestionSourceHash } from './grading-question-source-identity';
import {
  resolveQuestionVisualContentIdentity,
  type QuestionVisualContentResolver,
} from './question-visual-content-identity';

const GRADING_MAX_COMPLETION_TOKENS = 8000;

@Injectable()
export class GradingService {
  private readonly openai: OpenAI;
  private readonly model: string;
  private readonly logger = new Logger(GradingService.name);
  private readonly resolveQuestionVisualContent: QuestionVisualContentResolver = resolveQuestionVisualContentIdentity;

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
    this.openai = createGradingOpenAiClient({ apiKey, baseURL });
  }

  async gradeEssay<TEssay extends EssaySubmission = EssaySubmission>(
    request: { essay: TEssay },
    userId: string,
  ): Promise<Omit<GradingResponse, 'essay'> & { essay: TEssay }> {
    const { essay } = request;
    const wordCount = essay.content.split(/\s+/).filter((w) => w.length > 0).length;
    const questionSourceHashPromise = resolveSubmittedQuestionSourceHash({
      configService: this.configService,
      db: this.db,
      essay,
      resolveVisualContent: this.resolveQuestionVisualContent,
    });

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

    let aiText = '';
    const aiUsage = {
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      latencyMs: 0,
      finishReason: null as string | null,
    };
    const logUsage = (success: boolean, error?: string): void => {
      this.aiUsageLogService.logUsage({
        userId,
        type: 'grading',
        referenceId: essayId,
        model: this.model,
        promptTokens: aiUsage.promptTokens,
        completionTokens: aiUsage.completionTokens,
        totalTokens: aiUsage.totalTokens,
        latencyMs: aiUsage.latencyMs,
        success,
        ...(error && { error }),
      });
    };
    const startTime = Date.now();
    let lastErr: unknown;

    for (let attempt = 1; attempt <= GRADING_OPENAI_MAX_ATTEMPTS; attempt++) {
      try {
        const response = await this.openai.chat.completions.create({
          model: this.model,
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: user },
          ],
          response_format: { type: 'json_object' },
          max_completion_tokens: GRADING_MAX_COMPLETION_TOKENS,
        });
        const choice = response.choices[0];
        aiUsage.latencyMs = Date.now() - startTime;
        aiUsage.promptTokens = response.usage?.prompt_tokens ?? 0;
        aiUsage.completionTokens = response.usage?.completion_tokens ?? 0;
        aiUsage.totalTokens = response.usage?.total_tokens ?? 0;
        aiUsage.finishReason = choice?.finish_reason ?? null;
        aiText = choice?.message?.content ?? '';
        lastErr = null;
        break;
      } catch (err) {
        lastErr = err;
        const isRetryable =
          err instanceof OpenAI.APIConnectionTimeoutError ||
          err instanceof OpenAI.APIConnectionError ||
          (err instanceof OpenAI.APIError && err.status !== undefined && err.status >= 500);
        if (!isRetryable || attempt === GRADING_OPENAI_MAX_ATTEMPTS) {
          aiUsage.latencyMs = Date.now() - startTime;
          logUsage(false, err instanceof Error ? err.message : String(err));
          this.logger.error(`OpenAI grading failed after ${attempt} attempt(s)`, err);
          throw new InternalServerErrorException('Essay grading failed. Please try again later.');
        }
        this.logger.warn(`OpenAI attempt ${attempt} failed, retrying...`);
      }
    }

    if (lastErr || !aiText) {
      logUsage(false, 'OpenAI returned an empty grading response.');
      this.logger.error(
        `OpenAI grading returned empty response: finishReason=${aiUsage.finishReason ?? 'unknown'}, completionTokens=${aiUsage.completionTokens}`,
      );
      throw new InternalServerErrorException('Essay grading failed. Please try again later.');
    }

    if (aiUsage.finishReason && aiUsage.finishReason !== 'stop') {
      logUsage(false, `OpenAI ended grading response with finish_reason=${aiUsage.finishReason}.`);
      this.logger.error(
        `OpenAI grading ended before completion: finishReason=${aiUsage.finishReason}, completionTokens=${aiUsage.completionTokens}, responseChars=${aiText.length}`,
      );
      throw new InternalServerErrorException('Essay grading failed. Please try again later.');
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(aiText);
    } catch {
      logUsage(false, 'AI grading response was not valid JSON.');
      this.logger.error(
        `Failed to parse AI grading response as JSON: finishReason=${aiUsage.finishReason ?? 'unknown'}, completionTokens=${aiUsage.completionTokens}, responseChars=${aiText.length}`,
      );
      throw new InternalServerErrorException('Essay grading failed. Please try again later.');
    }

    // Keep malformed optional coaching output from invalidating an otherwise usable grade.
    // Word-count fields are deterministic server values and must not be trusted from the model.
    if (parsed && typeof parsed === 'object') {
      const record = parsed as Record<string, unknown>;
      const sanitizedSummary = sanitizeStrengthsSummary(record.strengthsSummary);
      if (sanitizedSummary) {
        record.strengthsSummary = sanitizedSummary;
      } else {
        delete record.strengthsSummary;
      }
      delete record.wordCount;
      delete record.wordCountWarning;
    }

    const validated = generatedGradingResponseSchema.safeParse(parsed);
    if (!validated.success) {
      const issues = validated.error.issues
        .slice(0, 5)
        .map((issue) => `${issue.path.join('.') || '<root>'}: ${issue.message}`)
        .join('; ');
      logUsage(false, `AI grading response schema invalid: ${issues}`);
      this.logger.error(
        `AI grading response validation failed: ${issues}; finishReason=${aiUsage.finishReason ?? 'unknown'}, completionTokens=${aiUsage.completionTokens}, responseChars=${aiText.length}`,
      );
      throw new InternalServerErrorException('Essay grading failed. Please try again later.');
    }

    const wordCountWarning = buildWordCountWarning(essay.task, wordCount);
    const alignedErrors = alignGrammarErrorsToEssay(essay.content, validated.data.errors);
    const overallBand = calculateOverallBand({
      taskResponse: validated.data.taskResponse.band,
      coherenceCohesion: validated.data.coherenceCohesion.band,
      lexicalResource: validated.data.lexicalResource.band,
      grammaticalRange: validated.data.grammaticalRange.band,
    });
    const gradingResult: Omit<GradingResponse, 'essay'> & { essay: TEssay } = {
      ...validated.data,
      overallBand,
      essay,
      errors: dedupeAlignedGrammarErrors(alignedErrors),
      submissionId: essayId.toHexString(),
      wordCount,
      ...(wordCountWarning ? { wordCountWarning } : {}),
    };

    const questionSourceHash = await questionSourceHashPromise;
    if (questionSourceHash) {
      try {
        await this.db.collection('essays').updateOne(
          { _id: essayId, userId },
          { $set: { questionSourceHash } },
        );
      } catch (err) {
        this.logger.warn('Failed to persist Task 1 visual identity; rewrite will remain unverifiable', err);
      }
    }

    try {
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
        wordCount: gradingResult.wordCount,
        ...(gradingResult.wordCountWarning && { wordCountWarning: gradingResult.wordCountWarning }),
        ...(gradingResult.strengthsSummary && { strengthsSummary: gradingResult.strengthsSummary }),
        ...(gradingResult.paragraphFeedback && { paragraphFeedback: gradingResult.paragraphFeedback }),
        ...(gradingResult.vocabularyEnhancements && { vocabularyEnhancements: gradingResult.vocabularyEnhancements }),
        model: this.model,
        gradedAt: new Date(),
      });
    } catch (err) {
      logUsage(false, 'Failed to persist grading result after AI response validation.');
      this.logger.error('Failed to persist grading result after AI response validation', err);
      throw err;
    }

    this.eventEmitter.emit('grading.completed', { userId });
    logUsage(true);

    return gradingResult;
  }
}
