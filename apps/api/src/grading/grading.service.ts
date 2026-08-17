import { Injectable, Inject, InternalServerErrorException, Logger } from '@nestjs/common';
import { Db, ObjectId } from 'mongodb';
import OpenAI from 'openai';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { MONGO_DB } from '../database/database.constants';
import {
  alignGrammarErrorsToEssay,
  type EssaySubmission,
  type GeneratedGradingResponse,
  type GradingRequest,
  type GradingResponse,
} from '@writebuddy/contracts';
import { buildGradingPrompt } from './grading-prompt-builder';
import { AiUsageLogService } from '../ai-usage-log/ai-usage-log.service';
import {
  createGradingOpenAiClient,
  GRADING_OPENAI_MAX_ATTEMPTS,
  resolveModelForTask,
} from './grading-openai-runtime';
import {
  applyErrorCriterionDerivation,
  dedupeAlignedGrammarErrors,
} from './grading-error-normalization';
import {
  GradingResponseRejection,
  parseValidatedGradingResponse,
} from './grading-response-validation';
import { buildWordCountWarning } from './word-count-warning';
import { calculateOverallBand } from './grading-band-scores';
import { resolveSubmittedQuestionSourceHash } from './grading-question-source-identity';
import {
  resolveQuestionVisualContentIdentity,
  type QuestionVisualContentResolver,
} from './question-visual-content-identity';

// gpt-5.6-luna is a reasoning model: its internal reasoning tokens count against
// max_completion_tokens. With the two added Task 2 blocks (logic-chain + sentence
// table) the visible output is also longer, so a tighter budget risks
// finish_reason=length, which the validator rejects. Headroom over the previous 8000.
const GRADING_MAX_COMPLETION_TOKENS = 12000;

@Injectable()
export class GradingService {
  private readonly openai: OpenAI;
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

    // Canonicalize the optional question reference before insert so
    // exact-string readers (e.g. admin submission counts) see every client's
    // submissions: valid hex in any case becomes lowercase; anything else can
    // never match a question id and is dropped rather than stored as an
    // unmatchable value.
    const questionId =
      essay.questionId && ObjectId.isValid(essay.questionId)
        ? new ObjectId(essay.questionId).toHexString()
        : undefined;

    const essayDoc = {
      userId,
      content: essay.content,
      question: essay.question,
      task: essay.task,
      type: essay.type,
      ...(questionId && { questionId }),
      wordCount,
      submittedAt: new Date(),
    };
    const { insertedId: essayId } = await this.db.collection('essays').insertOne(essayDoc);

    const { system, user } = buildGradingPrompt(essay.task, essay.type, essay.question, essay.content);

    const model = resolveModelForTask(essay.task, this.configService);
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
        model,
        promptTokens: aiUsage.promptTokens,
        completionTokens: aiUsage.completionTokens,
        totalTokens: aiUsage.totalTokens,
        latencyMs: aiUsage.latencyMs,
        success,
        ...(error && { error }),
      });
    };
    const startTime = Date.now();
    let validatedResponse: GeneratedGradingResponse | undefined;
    // Set when the final attempt degraded Task 2 taskResponse errors instead of
    // rejecting; recorded on the success usage log row so the rate is queryable.
    let degradeUsageError: string | undefined;

    // A reply that fails schema or Task 1 enforcement arrives over a healthy connection,
    // so the SDK will not retry it. Validating inside this loop spends a second call on
    // the model instead of failing the whole submission on one bad generation.
    for (let attempt = 1; attempt <= GRADING_OPENAI_MAX_ATTEMPTS; attempt++) {
      try {
        const response = await this.openai.chat.completions.create({
          model,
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

        const parseResult = parseValidatedGradingResponse({
          aiText: choice?.message?.content ?? '',
          finishReason: aiUsage.finishReason,
          completionTokens: aiUsage.completionTokens,
          task: essay.task,
          isFinalAttempt: attempt === GRADING_OPENAI_MAX_ATTEMPTS,
          learnerInput: { essay: essay.content, question: essay.question },
        });
        validatedResponse = parseResult.data;
        if (parseResult.foreignFieldPaths.length > 0) {
          this.logger.warn(
            `grading.script.sanitized task=${essay.task} paths=${parseResult.foreignFieldPaths.join('|')}`,
          );
        }
        if (parseResult.taskResponseDegrade) {
          degradeUsageError = parseResult.taskResponseDegrade.usageError;
          this.logger.warn(
            `grading.taskresponse.degraded task=${essay.task} dropped=${parseResult.taskResponseDegrade.droppedCount} reason=${degradeUsageError}`,
          );
        }
        break;
      } catch (err) {
        const isRetryable =
          err instanceof GradingResponseRejection ||
          err instanceof OpenAI.APIConnectionTimeoutError ||
          err instanceof OpenAI.APIConnectionError ||
          (err instanceof OpenAI.APIError && err.status !== undefined && err.status >= 500);
        if (!isRetryable || attempt === GRADING_OPENAI_MAX_ATTEMPTS) {
          aiUsage.latencyMs = Date.now() - startTime;
          if (err instanceof GradingResponseRejection) {
            logUsage(false, err.usageError);
            this.logger.error(`${err.logDetail}; attempts=${attempt}`);
          } else {
            logUsage(false, err instanceof Error ? err.message : String(err));
            this.logger.error(`OpenAI grading failed after ${attempt} attempt(s)`, err);
          }
          throw new InternalServerErrorException('Essay grading failed. Please try again later.');
        }
        this.logger.warn(`OpenAI attempt ${attempt} failed, retrying...`);
      }
    }

    if (!validatedResponse) {
      logUsage(false, 'OpenAI returned an empty grading response.');
      this.logger.error(
        `OpenAI grading produced no usable response: finishReason=${aiUsage.finishReason ?? 'unknown'}, completionTokens=${aiUsage.completionTokens}`,
      );
      throw new InternalServerErrorException('Essay grading failed. Please try again later.');
    }

    const wordCountWarning = buildWordCountWarning(essay.task, wordCount);
    const overallBand = calculateOverallBand({
      taskResponse: validatedResponse.taskResponse.band,
      coherenceCohesion: validatedResponse.coherenceCohesion.band,
      lexicalResource: validatedResponse.lexicalResource.band,
      grammaticalRange: validatedResponse.grammaticalRange.band,
    });
    const gradingResult: Omit<GradingResponse, 'essay'> & { essay: TEssay } = {
      ...validatedResponse,
      overallBand,
      essay,
      errors: this.prepareGradingErrors(essay, validatedResponse.errors),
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
        ...(gradingResult.logicAnalysis && { logicAnalysis: gradingResult.logicAnalysis }),
        ...(gradingResult.sentenceCorrections && { sentenceCorrections: gradingResult.sentenceCorrections }),
        ...(gradingResult.vocabularyEnhancements && { vocabularyEnhancements: gradingResult.vocabularyEnhancements }),
        model,
        gradedAt: new Date(),
      });
    } catch (err) {
      logUsage(false, 'Failed to persist grading result after AI response validation.');
      this.logger.error('Failed to persist grading result after AI response validation', err);
      throw err;
    }

    this.eventEmitter.emit('grading.completed', { userId });
    logUsage(true, degradeUsageError);

    return gradingResult;
  }

  /**
   * Shape model-reported errors into what the student sees.
   *
   * Alignment first, so every surviving span is quotable from the essay. Task 1 then
   * has its criterion re-derived from the reported error type, which must happen
   * before deduplication so the same span cannot be counted under two criteria. Every
   * severity the model reports is kept at every band — low-band students, who need the
   * feedback most, see minor/low notes too; volume is bounded by the prompt, not here.
   */
  private prepareGradingErrors(
    essay: EssaySubmission,
    errors: GeneratedGradingResponse['errors'],
  ): GradingResponse['errors'] {
    const aligned = alignGrammarErrorsToEssay(essay.content, errors);
    const withCriteria = applyErrorCriterionDerivation(
      aligned,
      essay.task === 'task1' ? 'task1' : 'task2',
    );
    return dedupeAlignedGrammarErrors(withCriteria);
  }
}
