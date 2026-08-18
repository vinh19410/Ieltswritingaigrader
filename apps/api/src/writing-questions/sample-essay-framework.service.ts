import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Db, ObjectId } from 'mongodb';
import OpenAI from 'openai';
import type { CollocationGroup, GuideSection } from '@writebuddy/contracts';
import { AiUsageLogService } from '../ai-usage-log/ai-usage-log.service';
import { MONGO_DB } from '../database/database.constants';
import { validateConfiguredMultimodalSource } from '../ielts-writing-framework/multimodal-source-policy';
import { createSampleSourceHash } from '../ielts-writing-framework/sample-source-identity';
import { runValidatedWritingGeneration, describeAttemptFailure, ValidatedWritingGenerationError } from '../ielts-writing-framework/validated-writing-generation';
import { createGradingOpenAiClient } from '../grading/grading-openai-runtime';
import {
  resolveLearningContentRuntime,
  type LearningContentRuntime,
} from './learning-content-openai-runtime';
import { buildLearningContentCompletionParams } from './learning-content-completion-params';
import { countVerbatimCollocationUsage, parseGeneratedSampleEssay } from './sample-essay-model-output';
import { buildSampleEssayMessages, type SampleEssayAnchors } from './sample-essay-prompt-builder';
import type { SampleEssayFrameworkEntry, WritingQuestionSampleDoc } from './sample-essay-types';
import { CollocationService } from './collocation.service';
import { WritingGuideService } from './writing-guide.service';
import {
  MISSING_TASK1_VISUAL_MESSAGE,
  hasMatchingTask1VisualStamp,
  isCurrentTask1VisualInventory,
  serializeVisualInventoryForPrompt,
  type Task1VisualInventory,
} from './task1-visual-inventory';
import {
  questionFilter,
  type WritingSurfaceGenerationOptions,
} from './writing-surface-generation-options';

const PUBLIC_STATUS = 'published';
// Learning-content runtime; token budget is applied through the host-aware adapter.
const MAX_COMPLETION_TOKENS = 8000;
// The prompt demands >=6 (Task 2) / >=4 (Task 1) collocations; validation only
// floors at 3 verbatim so an essay that inflects most phrases still passes.
const MIN_VERBATIM_COLLOCATIONS = 3;

export interface SampleEssayPrewarmResult {
  status: 'cached' | 'generated' | 'failed';
  reason?: string;
}

interface GeneratedEntry {
  entry: SampleEssayFrameworkEntry;
  fromCache: boolean;
}

@Injectable()
export class SampleEssayFrameworkService {
  private openai: OpenAI;
  private readonly model: string;
  private readonly runtime: LearningContentRuntime;
  private readonly inFlight = new Map<string, Promise<GeneratedEntry>>();

  constructor(
    @Inject(MONGO_DB) private readonly db: Db,
    private readonly configService: ConfigService,
    private readonly aiUsageLogService: AiUsageLogService,
    private readonly writingGuideService: WritingGuideService,
    private readonly collocationService: CollocationService,
  ) {
    this.runtime = resolveLearningContentRuntime(this.configService);
    this.model = this.runtime.model;
    this.openai = createGradingOpenAiClient({
      apiKey: this.runtime.apiKey,
      baseURL: this.runtime.baseURL,
    });
  }

  /** Generate (or reuse) the sample essay entry for one question; concurrent callers share one AI run. */
  async generateOnDemand(
    questionId: string,
    version: string,
    options?: WritingSurfaceGenerationOptions,
  ): Promise<SampleEssayFrameworkEntry> {
    assertFrameworkVersion(version);
    const { entry } = await this.enqueueGeneration(questionId, version, options);
    return entry;
  }

  async prewarmQuestion(questionId: string, version: string): Promise<SampleEssayPrewarmResult> {
    assertFrameworkVersion(version);
    const { fromCache } = await this.enqueueGeneration(questionId, version);
    return { status: fromCache ? 'cached' : 'generated' };
  }

  /**
   * Read-only cache check for inventory tooling (prewarm dry-run): true when
   * the doc holds a current entry for `version` (sourceHash match + parse).
   * Never generates — unlike `prewarmQuestion`.
   */
  isEntryCurrent(question: WritingQuestionSampleDoc, version: string): boolean {
    assertFrameworkVersion(version);
    return this.hasCurrentEntry(question, version);
  }

  private async enqueueGeneration(
    questionId: string,
    version: string,
    options?: WritingSurfaceGenerationOptions,
  ): Promise<GeneratedEntry> {
    const key = `${questionId}:${version}`;
    const existing = this.inFlight.get(key);
    if (existing && !options?.force) return existing;
    if (existing && options?.force) await existing.catch(() => undefined);

    const promise = this.generateEntry(questionId, version, options).finally(() => {
      if (this.inFlight.get(key) === promise) this.inFlight.delete(key);
    });
    this.inFlight.set(key, promise);
    return promise;
  }

  async prewarmFramework(version: string, apply: boolean) {
    assertFrameworkVersion(version);
    const questions = await this.db.collection<WritingQuestionSampleDoc>('writing_questions')
      .find({ status: PUBLIC_STATUS })
      .toArray();
    const summary = {
      total: questions.length,
      cached: 0,
      generated: 0,
      failed: 0,
      wouldGenerate: 0,
      failures: [] as Array<{ id: string; reason: string }>,
    };

    for (const question of questions) {
      if (!apply) {
        if (this.hasCurrentEntry(question, version)) summary.cached += 1;
        else summary.wouldGenerate += 1;
        continue;
      }
      const questionId = question._id.toString();
      let result: SampleEssayPrewarmResult;
      try {
        result = await this.prewarmQuestion(questionId, version);
      } catch (error) {
        // One question that keeps failing validation must not abort the fleet
        // prewarm; record it and keep going so the rest of the batch caches.
        // Provider failures carry the real cause; validation failures carry
        // their issue codes.
        let detail = '';
        if (error instanceof ValidatedWritingGenerationError) {
          if (error.providerError !== undefined) {
            const cause = error.providerError instanceof Error ? error.providerError.message : String(error.providerError);
            detail = `: ${cause}`;
          } else if (error.issues.length > 0) {
            detail = `: ${error.issues.join(',')}`;
          }
        }
        result = { status: 'failed', reason: `${error instanceof Error ? error.message : 'unknown error'}${detail}` };
      }
      summary[result.status] += 1;
      if (result.status === 'failed' && result.reason) summary.failures.push({ id: questionId, reason: result.reason });
    }
    return summary;
  }

  private async generateEntry(
    questionId: string,
    version: string,
    options?: WritingSurfaceGenerationOptions,
  ): Promise<GeneratedEntry> {
    if (!ObjectId.isValid(questionId)) throw new Error('Invalid question id');
    const collection = this.db.collection<WritingQuestionSampleDoc>('writing_questions');
    const objectId = new ObjectId(questionId);
    let question = await collection.findOne(questionFilter(objectId, options));
    if (!question) throw new Error('Question not found');
    const cached = !options?.force ? this.currentEntry(question, version) : undefined;
    if (cached) return { entry: cached, fromCache: true };

    const existingEntry = question.sampleEssayFrameworks?.[version];
    const liveHash = createSampleSourceHash(question);
    // Stale-hash same-version: CAS cannot persist H_new over an entry still
    // stamped H_old+G_old. Clear it before paying so the write uses $exists:false.
    if (existingEntry && existingEntry.sourceHash !== liveHash) {
      await collection.updateOne(questionFilter(objectId, options), {
        $unset: { [`sampleEssayFrameworks.${version}`]: '' },
      });
    }
    if (options?.force) {
      await collection.updateOne(questionFilter(objectId, options), {
        $unset: { [`sampleEssayFrameworks.${version}`]: '' },
      });
    }

    // The essay is anchored to the cached guide + collocation set, so make sure
    // both exist before generating (each service no-ops on a fresh cache).
    // A collocation failure must NOT kill the essay: the collocation service
    // throws on a single failed attempt, so catch it here and let the essay
    // generate without a collocation anchor (the verbatim floor only applies
    // when phrases exist). A guide failure still throws — the essay cannot
    // anchor without the guide.
    const depOptions = options
      ? {
          allowUnpublished: options.allowUnpublished,
          operatorUserId: options.operatorUserId,
        }
      : undefined;
    const [guideResult, collocationResult] = await Promise.allSettled([
      this.writingGuideService.getOrGenerateGuide(questionId, depOptions),
      this.collocationService.getOrGenerateSuggestions(questionId, depOptions),
    ]);
    if (guideResult.status === 'rejected') throw guideResult.reason;
    if (question.task === 'task1' && collocationResult.status === 'rejected') {
      throw collocationResult.reason;
    }
    if (collocationResult.status === 'rejected') {
      console.warn(
        `Collocation generation failed for question ${questionId}; generating essay without collocation anchor`,
        collocationResult.reason,
      );
    }
    // Re-read so the anchors below and the persisted caches in the source hash
    // are byte-identical to what later reads will hash.
    question = await collection.findOne(questionFilter(objectId, options));
    if (!question) throw new Error('Question not found');
    const cachedAfterDeps = this.currentEntry(question, version);
    if (cachedAfterDeps) return { entry: cachedAfterDeps, fromCache: true };

    if (question.task === 'task1') {
      if (!isCurrentTask1VisualInventory(question)) {
        throw new Error(MISSING_TASK1_VISUAL_MESSAGE);
      }
      if (!hasMatchingTask1VisualStamp(question, question.collocationSuggestions?.visualContentHash)) {
        throw new Error(MISSING_TASK1_VISUAL_MESSAGE);
      }
    }
    const imageUrl = question.task === 'task1' ? undefined : this.validateTask1Image(question.imageUrl);

    const anchors = this.buildAnchors(question);
    const phrases = anchors.collocations?.groups.flatMap(({ items }) => items.map(({ phrase }) => phrase)) ?? [];
    // Optimistic-concurrency anchors: this generation is only allowed to
    // persist while the doc's framework entry still carries (or still lacks)
    // this source hash AND still carries the same generatedAt. The hash alone
    // does not protect an admin *content* edit — editing essay text keeps the
    // source hash (sources unchanged), so only the restamped `generatedAt`
    // distinguishes it. Any admin essay write mid-generation (content edit
    // bumps generatedAt; re-anchor rewrites sourceHash) breaks one of the two
    // anchors and the persist filter below refuses to overwrite the admin's
    // edit with the now-stale AI output.
    const sourceHashAtStart = createSampleSourceHash(question);
    const generatedAtAtStart = question.sampleEssayFrameworks?.[version]?.generatedAt;
    const responses = new Map<string, OpenAI.Chat.Completions.ChatCompletion>();
    const generated = await runValidatedWritingGeneration({
      callModel: async ({ attemptKind, previousIssues }) => {
        const response = await this.openai.chat.completions.create(
          buildLearningContentCompletionParams({
            model: this.model,
            messages: buildSampleEssayMessages(
              question,
              imageUrl,
              attemptKind === 'repair' ? previousIssues : [],
              anchors,
              question.task === 'task1' && question.visualInventory
                ? serializeVisualInventoryForPrompt(question.visualInventory as Task1VisualInventory)
                : undefined,
            ),
            maxTokens: MAX_COMPLETION_TOKENS,
            baseURL: this.runtime.baseURL,
          }),
        );
        responses.set(attemptKind, response);
        return response.choices[0]?.message?.content ?? '';
      },
      validate: (text) => {
        const result = parseGeneratedSampleEssay(question.task, text);
        if (!result.ok) return { ok: false as const, issues: result.issues };
        if (phrases.length > 0
          && countVerbatimCollocationUsage(result.sections, phrases) < MIN_VERBATIM_COLLOCATIONS) {
          return { ok: false as const, issues: ['collocation_usage'] };
        }
        return { ok: true as const, value: result.sections };
      },
      onAttempt: async (event) => {
        const response = responses.get(event.attemptKind);
        await this.aiUsageLogService.logUsageAsync({
          userId: options?.operatorUserId ?? 'system',
          type: 'sample_essay',
          referenceId: question._id,
          model: this.model,
          promptTokens: response?.usage?.prompt_tokens ?? 0,
          completionTokens: response?.usage?.completion_tokens ?? 0,
          totalTokens: response?.usage?.total_tokens ?? 0,
          latencyMs: event.latencyMs,
          success: event.validationOutcome === 'valid',
          // Includes the provider error message on provider_error; issues
          // alone are empty there, which used to log failures with no reason.
          error:
            event.validationOutcome === 'valid'
              ? undefined
              : describeAttemptFailure(event).slice(0, 300),
          frameworkVersion: version,
          attemptKind: event.attemptKind,
          validationOutcome: event.validationOutcome,
        });
      },
    });

    const imageFilter = question.imageUrl === undefined ? { $exists: false } : question.imageUrl;
    const generatedAt = new Date();
    const entryHashFilter = `sampleEssayFrameworks.${version}.sourceHash`;
    const entryGeneratedAtFilter = `sampleEssayFrameworks.${version}.generatedAt`;
    const result = await collection.updateOne(
      {
        ...questionFilter(question._id, options),
        task: question.task,
        type: question.type,
        prompt: question.prompt,
        imageUrl: imageFilter,
        // CAS: the framework entry must still be absent or still carry both
        // anchors this generation started from (see above).
        $or: [
          { [entryHashFilter]: { $exists: false } },
          { [entryHashFilter]: sourceHashAtStart, [entryGeneratedAtFilter]: generatedAtAtStart },
        ],
      },
      {
        $set: {
          [`sampleEssayFrameworks.${version}`]: {
            sourceHash: sourceHashAtStart,
            sections: generated.value,
            generatedAt,
          },
        },
      },
    );
    if (result.matchedCount !== 1) {
      throw new Error('Question source changed during generation');
    }
    return {
      entry: { sourceHash: sourceHashAtStart, sections: generated.value, generatedAt },
      fromCache: false,
    };
  }

  private currentEntry(question: WritingQuestionSampleDoc, version: string): SampleEssayFrameworkEntry | undefined {
    return resolveCurrentSampleEssayEntry(question, version);
  }

  private hasCurrentEntry(question: WritingQuestionSampleDoc, version: string): boolean {
    return this.currentEntry(question, version) !== undefined;
  }

  private buildAnchors(question: WritingQuestionSampleDoc): SampleEssayAnchors {
    // A structurally-bad cached collocation set (regeneration failed, so the
    // old shape is still on the doc) must be dropped, not cast — anchoring
    // must never crash the essay it is supposed to decorate. An empty result
    // also yields no anchor so the prompt never advertises a vocabulary list
    // it does not carry.
    const collocationGroups = question.collocationSuggestions
      ? toSafeCollocationGroups(question.collocationSuggestions.groups)
      : [];
    return {
      guide: question.writingGuide
        ? { sections: question.writingGuide.sections as GuideSection[] }
        : undefined,
      collocations: collocationGroups.length > 0 ? { groups: collocationGroups } : undefined,
    };
  }
  private validateTask1Image(imageUrl: string | undefined): string | undefined {
    if (!imageUrl) return undefined;
    const policy = validateConfiguredMultimodalSource(imageUrl, {
      configuredHosts: this.configService.get<string>('SAMPLE_ESSAY_IMAGE_HOSTS'),
      defaultHosts: ['cms.youpass.vn'],
      r2PublicUrl: this.configService.get<string>('R2_PUBLIC_URL'),
    });
    return policy.ok ? policy.url : undefined;
  }
}

export function resolveCurrentSampleEssayEntry(
  question: WritingQuestionSampleDoc,
  version: string,
): SampleEssayFrameworkEntry | undefined {
  const entry = question.sampleEssayFrameworks?.[version];
  if (!entry || entry.sourceHash !== createSampleSourceHash(question)) return undefined;
  return parseGeneratedSampleEssay(
    question.task,
    JSON.stringify({ sections: entry.sections }),
  ).ok ? entry : undefined;
}

export function assertFrameworkVersion(version: string): void {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(version)) throw new Error('Invalid framework version');
}

/**
 * Validate a cached collocation set far enough for anchor use: every group
 * needs a string category and items whose phrases are strings. Returns the
 * groups as-is when the shape holds; an unparseable set becomes an empty list
 * so the essay generates without a collocation anchor instead of crashing.
 */
function toSafeCollocationGroups(groups: unknown): CollocationGroup[] {
  if (!Array.isArray(groups) || groups.length === 0) return [];
  const safe: CollocationGroup[] = [];
  for (const group of groups) {
    if (typeof group !== 'object' || group === null) return [];
    const { category, items } = group as { category?: unknown; items?: unknown };
    if (typeof category !== 'string' || !Array.isArray(items)) return [];
    if (items.some((item) => typeof (item as { phrase?: unknown })?.phrase !== 'string')) return [];
    safe.push({ category, items: items as CollocationGroup['items'] });
  }
  return safe;
}
