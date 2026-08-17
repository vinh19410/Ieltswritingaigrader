import { Injectable, Inject } from '@nestjs/common';
import { Collection, Db, ObjectId } from 'mongodb';
import OpenAI from 'openai';
import pLimit from 'p-limit';
import { ConfigService } from '@nestjs/config';
import { MONGO_DB } from '../database/database.constants';
import { AiUsageLogService } from '../ai-usage-log/ai-usage-log.service';
import { runValidatedWritingGeneration, describeAttemptFailure } from '../ielts-writing-framework/validated-writing-generation';
import { validateConfiguredMultimodalSource } from '../ielts-writing-framework/multimodal-source-policy';
import {
  GUIDE_SCHEMA_VERSION,
  type GuideSection,
  type WritingGuideResponse,
} from '@writebuddy/contracts';
import { buildWritingGuideMessages } from './writing-guide-prompt-builder';
import { isCachedWritingGuideCurrent, parseGeneratedWritingGuide } from './writing-guide-model-output';
import {
  questionFilter,
  type WritingSurfaceGenerationOptions,
} from './writing-surface-generation-options';

/** Inline sleep helper (matches fetch-json-with-retry.ts convention — no shared util yet). */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const PUBLIC_WRITING_QUESTION_STATUS = 'published';

// OPENAI_MODEL is a reasoning model (gpt-5.6-luna): reasoning tokens count
// against this budget on top of the generated scaffold, so the rich Task 2
// guide needs headroom well above the legacy 6000. Truncation is caught via
// finish_reason and routed through the repair loop rather than parsed blind.
const MAX_COMPLETION_TOKENS = 12000;

interface WritingQuestionDoc {
  _id: ObjectId;
  task: string;
  type: string;
  title: string;
  prompt: string;
  imageUrl?: string;
  status?: string;
  writingGuide?: {
    sections: GuideSection[];
    generatedAt: Date;
    version?: string;
  };
}

export interface WritingGuidePrewarmSummary {
  total: number;
  cached: number;
  generated: number;
  failed: number;
  wouldGenerate: number;
  /** Number of batches actually processed (apply mode only; 0 in dry-run). */
  batches?: number;
  /** Effective batch size (apply mode only). */
  batchSize?: number;
  /** Effective inter-batch delay in ms (apply mode only). */
  batchDelayMs?: number;
}

@Injectable()
export class WritingGuideService {
  private readonly openai: OpenAI;
  private readonly model: string;
  // Dedupe in-flight generation+persist per question so concurrent requests
  // (or a prewarm sweep + a user request) share ONE AI call AND ONE cache
  // write instead of fanning out into duplicate token spend + duplicate writes.
  private readonly inFlight = new Map<string, Promise<{ sections: GuideSection[]; generatedAt: Date }>>();

  constructor(
    @Inject(MONGO_DB) private readonly db: Db,
    private readonly configService: ConfigService,
    private readonly aiUsageLogService: AiUsageLogService,
  ) {
    const apiKey = this.configService.get<string>('OPENAI_API_KEY');
    if (!apiKey) {
      throw new Error('OPENAI_API_KEY environment variable is required');
    }
    const baseURL = this.configService.get<string>('OPENAI_BASE_URL');
    this.model = this.configService.get<string>('OPENAI_MODEL', 'gpt-4o-mini');
    this.openai = new OpenAI({ apiKey, baseURL });
  }

  async getOrGenerateGuide(
    questionId: string,
    options?: WritingSurfaceGenerationOptions,
  ): Promise<WritingGuideResponse | null> {
    const collection = this.db.collection<WritingQuestionDoc>('writing_questions');

    let objectId: ObjectId;
    try {
      objectId = new ObjectId(questionId);
    } catch {
      return null;
    }

    const doc = await collection.findOne(questionFilter(objectId, options));
    if (!doc) return null;

    // Versioned cache: serve cached sections only when the schema version
    // matches AND the cached sections still parse against the current
    // framework (a current-stamp cache can predate the 4-part Task 2 lock).
    // A missing/stale version or a parse failure triggers a lazy regenerate
    // (no big-bang invalidate; prewarm backfills in the background).
    const cached = !options?.force && this.isFreshGuide(doc) ? doc.writingGuide : undefined;
    if (cached) {
      return {
        questionId,
        sections: cached.sections,
        generatedAt: cached.generatedAt.toISOString(),
        version: GUIDE_SCHEMA_VERSION,
      };
    }

    const generated = await this.generateAndPersistGuide(doc, collection, options);

    return {
      questionId,
      sections: generated.sections,
      generatedAt: generated.generatedAt.toISOString(),
      version: GUIDE_SCHEMA_VERSION,
    };
  }

  /**
   * Prewarm a single question's guide cache. Idempotent for version-current,
   * structurally valid caches: such a doc returns `cached` without an AI
   * call. Used by the prewarm command and safe to call concurrently
   * (in-flight dedupe covers both the AI call and the cache write).
   */
  async prewarmQuestion(questionId: string): Promise<'cached' | 'generated' | 'failed'> {
    if (!ObjectId.isValid(questionId)) return 'failed';
    const collection = this.db.collection<WritingQuestionDoc>('writing_questions');
    const doc = await collection.findOne({
      _id: new ObjectId(questionId),
      status: PUBLIC_WRITING_QUESTION_STATUS,
    });
    if (!doc) return 'failed';
    if (this.isFreshGuide(doc)) return 'cached';

    try {
      await this.generateAndPersistGuide(doc, collection);
      return 'generated';
    } catch {
      // Never cache a failed generation: the next request retries fresh.
      return 'failed';
    }
  }

  /**
   * Sweep published questions and inventory or prewarm their guide cache.
   *
   * Dry-run inventories how many would be generated; `--apply` generates and
   * persists each stale/missing entry. `taskFilter` scopes the sweep to one
   * task ('task1' | 'task2') when a caller wants a targeted sweep
   * (default: both tasks).
   *
   * Batch processing: when `apply` is set, stale questions are processed in
   * batches of `batchSize` (default 1 = sequential, backward-compatible).
   * Within a batch, up to `batchSize` questions run concurrently via a p-limit
   * limiter (the in-flight dedupe still coalesces any same-key overlap), and
   * the sweep sleeps `batchDelayMs` between batches to respect OpenAI rate
   * limits. Progress is written to stderr after each batch so stdout stays
   * clean for the final JSON summary.
   */
  async prewarmGuides(
    apply: boolean,
    taskFilter?: 'task1' | 'task2',
    options?: { batchSize?: number; batchDelayMs?: number },
  ): Promise<WritingGuidePrewarmSummary> {
    const collection = this.db.collection<WritingQuestionDoc>('writing_questions');
    const filter: Record<string, unknown> = { status: PUBLIC_WRITING_QUESTION_STATUS };
    if (taskFilter) filter.task = taskFilter;
    const questions = await collection.find(filter).toArray();
    const summary: WritingGuidePrewarmSummary = {
      total: questions.length,
      cached: 0,
      generated: 0,
      failed: 0,
      wouldGenerate: 0,
    };

    // Dry-run: count cached vs wouldGenerate sequentially (no AI calls).
    if (!apply) {
      for (const question of questions) {
        if (this.isFreshGuide(question)) {
          summary.cached += 1;
        } else {
          summary.wouldGenerate += 1;
        }
      }
      return summary;
    }

    // Apply mode: separate already-cached from the work list, then batch the rest.
    const work: WritingQuestionDoc[] = [];
    for (const question of questions) {
      if (this.isFreshGuide(question)) {
        summary.cached += 1;
      } else {
        work.push(question);
      }
    }

    const batchSize = Math.max(1, options?.batchSize ?? 1);
    const batchDelayMs = Math.max(0, options?.batchDelayMs ?? 0);
    const batchCount = Math.ceil(work.length / batchSize);
    const limit = pLimit(batchSize);
    const startedAt = Date.now();

    for (let b = 0; b < batchCount; b += 1) {
      const slice = work.slice(b * batchSize, (b + 1) * batchSize);
      const results = await Promise.all(
        slice.map((question) => limit(() => this.prewarmQuestion(question._id.toString()))),
      );
      for (const result of results) summary[result] += 1;

      // Progress to stderr (stdout reserved for the final JSON summary).
      const done = summary.generated + summary.failed;
      const elapsedMin = (Date.now() - startedAt) / 60000;
      const rate = done > 0 ? done / elapsedMin : 0;
      const remaining = work.length - done;
      const etaMin = rate > 0 ? remaining / rate : 0;
      console.error(
        `--- Batch ${b + 1}/${batchCount} | generated=${summary.generated} failed=${summary.failed} ETA ~${etaMin.toFixed(1)}m`,
      );

      if (batchDelayMs > 0 && b < batchCount - 1) await sleep(batchDelayMs);
    }

    summary.batches = batchCount;
    summary.batchSize = batchSize;
    summary.batchDelayMs = batchDelayMs;
    return summary;
  }

  /**
   * Cache-hit predicate shared by every serving/prewarm gate: the version
   * stamp must match AND the cached sections must still parse against the
   * current framework. Serving on a hit returns the original Mongo bytes —
   * the parse runs on a stringified copy and never mutates the cache.
   */
  private isFreshGuide(doc: WritingQuestionDoc): boolean {
    return Boolean(
      doc.writingGuide
      && doc.writingGuide.version === GUIDE_SCHEMA_VERSION
      && isCachedWritingGuideCurrent(doc.task, doc.writingGuide.sections),
    );
  }

  /**
   * Generate (via the validated AI loop) AND persist the guide in one
   * in-flight-deduped unit, so concurrent callers (two user requests, or a
   * prewarm sweep + a user request) share ONE AI call AND ONE cache write
   * instead of fanning out into duplicate writes. Returns the generated
   * sections + timestamp so callers can build their response shape.
   */
  private async generateAndPersistGuide(
    question: WritingQuestionDoc,
    collection: Collection<WritingQuestionDoc>,
    options?: WritingSurfaceGenerationOptions,
  ): Promise<{ sections: GuideSection[]; generatedAt: Date }> {
    const key = question._id.toString();
    // Force must not return a lazy run already in flight. Wait for it first so
    // its write cannot land after we $unset, then start a fresh run.
    const existing = this.inFlight.get(key);
    if (existing && !options?.force) return existing;
    if (existing && options?.force) await existing.catch(() => undefined);

    const promise = this.generateAndPersistGuideUncached(question, collection, options).finally(
      () => {
        if (this.inFlight.get(key) === promise) this.inFlight.delete(key);
      },
    );
    this.inFlight.set(key, promise);
    return promise;
  }

  private async generateAndPersistGuideUncached(
    question: WritingQuestionDoc,
    collection: Collection<WritingQuestionDoc>,
    options?: WritingSurfaceGenerationOptions,
  ): Promise<{ sections: GuideSection[]; generatedAt: Date }> {
    // A task outside the enum cannot produce a framework-valid guide: the
    // freshness gate would keep rejecting whatever gets persisted, so every
    // read would re-pay a generation that never converges. Fail
    // deterministically before any AI call instead.
    if (question.task !== 'task1' && question.task !== 'task2') {
      throw new Error(`Cannot generate writing guide for unsupported task "${question.task}"`);
    }
    if (options?.force) {
      await collection.updateOne(questionFilter(question._id, options), {
        $unset: { writingGuide: '' },
      });
    }
    const userId = options?.operatorUserId ?? 'system';
    const responses = new Map<'initial' | 'repair', OpenAI.Chat.Completions.ChatCompletion>();
    // Carry the finish_reason from callModel into validate, since validate
    // only sees the raw text. When the model hit the token cap (length) the
    // JSON is almost always unclosed, so we surface `truncated` as a first
    // issue — the repair prompt knows to shorten output for that code.
    let lastFinishReason: string | undefined;
    // Image input is lenient: an invalid or missing image downgrades the call
    // to text-only instead of failing guide generation (unlike the sample
    // essay, which hard-requires a valid Task 1 visual).
    const guideImageUrl = this.validateGuideImage(question.imageUrl);

    const { value: sections } = await runValidatedWritingGeneration({
      callModel: async ({ attemptKind, previousIssues }) => {
        const response = await this.openai.chat.completions.create({
          model: this.model,
          messages: buildWritingGuideMessages(
            { ...question, imageUrl: guideImageUrl },
            attemptKind === 'repair' ? previousIssues : [],
          ),
          response_format: { type: 'json_object' },
          max_completion_tokens: MAX_COMPLETION_TOKENS,
        });
        responses.set(attemptKind, response);
        // Capture finish_reason for validate, then return the text as-received.
        // Returning (not throwing) on truncation lets the validator fail and
        // run one repair attempt; throwing would be treated as a provider
        // error and abort immediately without a repair.
        lastFinishReason = response.choices[0]?.finish_reason;
        return response.choices[0]?.message?.content ?? '';
      },
      validate: (text) => {
        const result = parseGeneratedWritingGuide(question.task, text);
        if (result.ok) return { ok: true as const, value: result.sections };
        // Prepend `truncated` when the model stopped on length so the repair
        // prompt asks to shorten rather than just "fix JSON". Dedup keeps a
        // parse error + truncation from duplicating the code.
        const issues =
          lastFinishReason === 'length' && !result.issues.includes('truncated')
            ? ['truncated', ...result.issues]
            : result.issues;
        return { ok: false as const, issues };
      },
      onAttempt: async (event) => {
        const response = responses.get(event.attemptKind);
        await this.aiUsageLogService.logUsageAsync({
          userId,
          type: 'writing_guide',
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
        });
      },
    });

    const generatedAt = new Date();
    const writeFilter = options?.force
      ? { ...questionFilter(question._id, options), writingGuide: { $exists: false } }
      : questionFilter(question._id, options);
    const writeResult = await collection.updateOne(writeFilter, {
      $set: {
        writingGuide: { sections, generatedAt, version: GUIDE_SCHEMA_VERSION },
      },
    });
    if (writeResult.matchedCount !== 1) {
      throw new Error('Question source changed during generation');
    }
    return { sections, generatedAt };
  }

  /**
   * Validate a question image for multimodal guide input. Returns the URL
   * when it passes the configured source policy, `undefined` otherwise —
   * generation continues text-only rather than failing.
   */
  private validateGuideImage(imageUrl: string | undefined): string | undefined {
    if (!imageUrl) return undefined;
    const policy = validateConfiguredMultimodalSource(imageUrl, {
      configuredHosts: this.configService.get<string>('SAMPLE_ESSAY_IMAGE_HOSTS'),
      defaultHosts: ['cms.youpass.vn'],
      r2PublicUrl: this.configService.get<string>('R2_PUBLIC_URL'),
    });
    return policy.ok ? policy.url : undefined;
  }
}
