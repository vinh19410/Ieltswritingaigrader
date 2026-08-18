import { Inject, Injectable } from '@nestjs/common';
import { Db } from 'mongodb';
import OpenAI from 'openai';
import pLimit from 'p-limit';
import { GUIDE_SCHEMA_VERSION } from '@writebuddy/contracts';
import { MONGO_DB } from '../database/database.constants';
import { IELTS_WRITING_FRAMEWORK_VERSION } from '../ielts-writing-framework/ielts-writing-framework';
import { ValidatedWritingGenerationError } from '../ielts-writing-framework/validated-writing-generation';
import { CollocationService, COLLOCATION_PROMPT_VERSION } from './collocation.service';
import { SampleEssayFrameworkService, assertFrameworkVersion } from './sample-essay-framework.service';
import type { WritingQuestionSampleDoc } from './sample-essay-types';
import { isCachedWritingGuideCurrent } from './writing-guide-model-output';
import { hasMatchingTask1VisualStamp } from './task1-visual-inventory';
import { WritingGuideService } from './writing-guide.service';
import {
  LEARNING_CONTENT_KINDS,
  emptyTotals,
  type LearningContentKind,
  type LearningContentPrewarmRecord,
  type LearningContentPrewarmStatus,
  type LearningContentPrewarmSummary,
  type LearningContentPrewarmTotals,
} from './learning-content-prewarm-report';

const PUBLIC_STATUS = 'published';

/**
 * A sustained run of consecutive provider errors means the model endpoint is
 * down (auth, quota, missing channel); grinding the remaining questions for
 * hours cannot succeed, so the sweep stops and reports why.
 */
const ABORT_AFTER_CONSECUTIVE_ERRORS = 10;

/** Clip a failure reason so one progress line stays readable on a terminal. */
function clip(text: string, max = 160): string {
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

/** Sweep-wide provider-failure streak shared across the per-kind phases. */
interface PrewarmAbortState {
  consecutiveErrors: number;
  reason?: string;
}

/** Inline sleep helper (matches fetch-json-with-retry.ts convention — no shared util yet). */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * The sweep spends OpenAI tokens against whatever `MONGODB_URI` points at and
 * is meant for the local dev database only; refuse outright in production.
 */
function isFreshPrewarmGuide(doc: WritingQuestionSampleDoc): boolean {
  if (
    doc.writingGuide?.version !== GUIDE_SCHEMA_VERSION
    || !isCachedWritingGuideCurrent(doc.task, doc.writingGuide.sections)
  ) {
    return false;
  }
  if (doc.task !== 'task1') return true;
  return hasMatchingTask1VisualStamp(doc, doc.writingGuide.visualContentHash);
}

function isFreshPrewarmCollocations(doc: WritingQuestionSampleDoc): boolean {
  if (doc.collocationSuggestions?.version !== COLLOCATION_PROMPT_VERSION) return false;
  if (doc.task !== 'task1') return true;
  return hasMatchingTask1VisualStamp(doc, doc.collocationSuggestions.visualContentHash);
}

function assertLocalOnlyRun(): void {
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'prewarm-learning-content is a local-only tool; refusing to run with NODE_ENV=production',
    );
  }
}

/**
 * One `writing_questions` doc as the sweep reads it. Reuses the essay doc
 * type (the strictest consumer): the essay inventory hashes guide +
 * collocation caches, so trimmed docs would misreport as stale.
 */
type PrewarmQuestionDoc = WritingQuestionSampleDoc;

export interface LearningContentPrewarmOptions {
  apply?: boolean;
  task?: 'task1' | 'task2';
  /** Defaults to the framework version compiled into this process. */
  essayVersion?: string;
  batchSize?: number;
  batchDelayMs?: number;
  /** Cap on questions processed (first N in collection order) — smoke runs. */
  limit?: number;
}

/** Per-question outcome of one content-kind run inside the sweep. */
type PhaseOutcome = Pick<LearningContentPrewarmRecord, 'status' | 'detail'>;

/**
 * Domain/validation failures are `failed` (deterministic — same input keeps
 * failing); provider/infra failures are `error` (worth retrying later).
 * The validated generation loop wraps every provider failure in a
 * `ValidatedWritingGenerationError`, so the wrap must be unwrapped (via its
 * `providerError`) before the raw `OpenAI.APIError` check can ever match.
 */
function classifyPrewarmError(error: unknown): PhaseOutcome {
  if (error instanceof ValidatedWritingGenerationError) {
    if (error.providerError !== undefined) {
      const cause = error.providerError instanceof Error ? error.providerError.message : String(error.providerError);
      return { status: 'error', detail: `provider request failed: ${cause}` };
    }
    // Empty issues should not happen, but never record a reasonless failure.
    const issues = error.issues.length > 0 ? error.issues.join(', ') : error.message;
    return { status: 'failed', detail: `validation failed: ${issues}` };
  }
  if (error instanceof OpenAI.APIError) {
    return { status: 'error', detail: `openai provider error: ${error.message}` };
  }
  return { status: 'failed', detail: error instanceof Error ? error.message : String(error) };
}

/**
 * Orchestrates the local learning-content prewarm sweep across the three
 * cached surfaces, in dependency order: writing guide → collocations →
 * sample essay. The essay's source hash digests the guide and collocation
 * caches, so prewarming them first is what makes the essay phase cheap and
 * stable.
 *
 * Dry-run inventories how many entries an `--apply` run would generate (no
 * AI calls). Apply runs each kind in p-limit batches with an inter-batch
 * delay, records a per-question × per-content result (`success` splits into
 * cached/generated; `failed`/`error` carry the reason), and never lets one
 * question abort the sweep — except a sustained provider outage (10
 * consecutive `error` results), which stops the sweep instead of burning
 * hours against a dead endpoint.
 */
@Injectable()
export class LearningContentPrewarmService {
  constructor(
    @Inject(MONGO_DB) private readonly db: Db,
    private readonly writingGuideService: WritingGuideService,
    private readonly collocationService: CollocationService,
    private readonly frameworkService: SampleEssayFrameworkService,
  ) {}

  async prewarmAll(options: LearningContentPrewarmOptions = {}): Promise<LearningContentPrewarmSummary> {
    assertLocalOnlyRun();
    const essayVersion = options.essayVersion ?? IELTS_WRITING_FRAMEWORK_VERSION;
    // Fail fast on a bad --essay-version: letting it through would turn a
    // dry-run into a mid-inventory abort and an apply into three sweeps of
    // identical per-question "Invalid framework version" failures.
    assertFrameworkVersion(essayVersion);
    const startedAt = new Date();
    const allQuestions = await this.loadQuestions(options.task);
    // First N in collection order; the clamp keeps a negative limit from
    // making slice() drop trailing questions instead (a negative end is an
    // offset from the end).
    const questions = options.limit !== undefined ? allQuestions.slice(0, Math.max(0, options.limit)) : allQuestions;

    const totals = {} as Record<LearningContentKind, LearningContentPrewarmTotals>;
    for (const kind of LEARNING_CONTENT_KINDS) {
      totals[kind] = emptyTotals();
      totals[kind].total = questions.length;
    }

    const records: LearningContentPrewarmRecord[] = [];
    if (!options.apply) {
      this.inventory(questions, essayVersion, totals);
      return this.buildSummary(options, essayVersion, startedAt, totals, records);
    }

    const abortState: PrewarmAbortState = { consecutiveErrors: 0 };
    await this.runPhase('writing-guide', questions, totals, records, options, abortState, async (doc) => {
      // The enumerated doc already tells us the cached version; a current
      // stamp AND sections that still parse against the current framework
      // mean no AI call and not even the service's own re-read.
      if (isFreshPrewarmGuide(doc)) {
        return { status: 'success', detail: 'cached' };
      }
      const guide = await this.writingGuideService.getOrGenerateGuide(doc._id.toString());
      if (!guide) return { status: 'failed', detail: 'Question not found' };
      return { status: 'success', detail: 'generated' };
    });
    if (!abortState.reason) {
      await this.runPhase('collocations', questions, totals, records, options, abortState, async (doc) => {
        const outcome = await this.collocationService.prewarmQuestion(doc._id.toString());
        return { status: 'success', detail: outcome };
      });
    }
    if (!abortState.reason) {
      await this.runPhase('sample-essay', questions, totals, records, options, abortState, async (doc) => {
        const outcome = await this.frameworkService.prewarmQuestion(doc._id.toString(), essayVersion);
        return { status: 'success', detail: outcome.status };
      });
    }

    return this.buildSummary(options, essayVersion, startedAt, totals, records, abortState.reason);
  }

  private async loadQuestions(task?: 'task1' | 'task2'): Promise<PrewarmQuestionDoc[]> {
    const filter: Record<string, unknown> = { status: PUBLIC_STATUS };
    if (task) filter.task = task;
    // Full docs (no projection): the essay inventory hashes the guide +
    // collocation caches, so trimmed docs would misreport as stale.
    return this.db.collection<PrewarmQuestionDoc>('writing_questions').find(filter).toArray();
  }

  /**
   * Dry-run inventory per content kind. Guide accuracy is exact (the serving
   * path gates on version + structural parse); the essay check reuses the
   * exact hash + parse gate; the collocation check is version-only — a
   * version-current cache with unparseable groups is a rare corrupted-write
   * edge that only the apply path can surface.
   */
  private inventory(
    questions: PrewarmQuestionDoc[],
    essayVersion: string,
    totals: Record<LearningContentKind, LearningContentPrewarmTotals>,
  ): void {
    for (const doc of questions) {
      if (isFreshPrewarmGuide(doc)) {
        totals['writing-guide'].cached += 1;
      } else {
        totals['writing-guide'].wouldGenerate += 1;
      }

      if (isFreshPrewarmCollocations(doc)) {
        totals.collocations.cached += 1;
      } else {
        totals.collocations.wouldGenerate += 1;
      }

      if (this.frameworkService.isEntryCurrent(doc, essayVersion)) totals['sample-essay'].cached += 1;
      else totals['sample-essay'].wouldGenerate += 1;
    }
  }

  /** Run one content kind over all questions in batches, recording each outcome. */
  private async runPhase(
    kind: LearningContentKind,
    questions: PrewarmQuestionDoc[],
    totals: Record<LearningContentKind, LearningContentPrewarmTotals>,
    records: LearningContentPrewarmRecord[],
    options: Pick<LearningContentPrewarmOptions, 'batchSize' | 'batchDelayMs'>,
    abortState: PrewarmAbortState,
    runOne: (doc: PrewarmQuestionDoc) => Promise<PhaseOutcome>,
  ): Promise<void> {
    const batchSize = Math.max(1, options.batchSize ?? 1);
    const batchDelayMs = Math.max(0, options.batchDelayMs ?? 0);
    const batchCount = Math.ceil(questions.length / batchSize);
    if (batchCount === 0) return;
    const limit = pLimit(batchSize);
    const phaseTotals = totals[kind];
    const startedAt = Date.now();

    for (let b = 0; b < batchCount; b += 1) {
      const slice = questions.slice(b * batchSize, (b + 1) * batchSize);
      const batchRecords = await Promise.all(
        slice.map((doc) =>
          limit(async () => {
            const started = Date.now();
            let outcome: PhaseOutcome;
            try {
              outcome = await runOne(doc);
            } catch (error) {
              outcome = classifyPrewarmError(error);
            }
            const record: LearningContentPrewarmRecord = {
              questionId: doc._id.toString(),
              task: doc.task,
              type: doc.type,
              ...(doc.title !== undefined ? { title: doc.title } : {}),
              content: kind,
              status: outcome.status,
              detail: outcome.detail,
              durationMs: Date.now() - started,
            };
            return record;
          }),
        ),
      );

      for (const record of batchRecords) {
        records.push(record);
        if (record.status === 'success') {
          phaseTotals.success += 1;
          if (record.detail === 'cached') phaseTotals.cached += 1;
          else phaseTotals.generated += 1;
        } else {
          phaseTotals[record.status] += 1;
        }
        // Provider-error streak is sweep-wide: any success or deterministic
        // failure proves the endpoint still works, so the streak resets.
        abortState.consecutiveErrors = record.status === 'error' ? abortState.consecutiveErrors + 1 : 0;
      }

      // Progress to stderr (stdout reserved for the final JSON summary), with
      // the batch's failure reasons attached — counters alone hid outages.
      const done = phaseTotals.cached + phaseTotals.generated + phaseTotals.failed + phaseTotals.error;
      const elapsedMin = (Date.now() - startedAt) / 60000;
      const rate = done > 0 ? done / elapsedMin : 0;
      const etaMin = rate > 0 ? (questions.length - done) / rate : 0;
      const lastFailed = [...batchRecords].reverse().find((record) => record.status === 'failed' && record.detail);
      const lastError = [...batchRecords].reverse().find((record) => record.status === 'error' && record.detail);
      const reasons: string[] = [];
      if (lastFailed) reasons.push(`failed="${clip(lastFailed.detail)}"`);
      if (lastError) reasons.push(`error="${clip(lastError.detail)}"`);
      console.error(
        `--- [${kind}] batch ${b + 1}/${batchCount} | success=${phaseTotals.success} failed=${phaseTotals.failed} error=${phaseTotals.error} ETA ~${etaMin.toFixed(1)}m` +
          (reasons.length > 0 ? ` | ${reasons.join(' ')}` : ''),
      );

      if (abortState.consecutiveErrors >= ABORT_AFTER_CONSECUTIVE_ERRORS) {
        abortState.reason =
          `aborted after ${abortState.consecutiveErrors} consecutive provider errors; ` +
          `last: ${lastError ? clip(lastError.detail, 300) : 'unknown'}`;
        break;
      }

      if (batchDelayMs > 0 && b < batchCount - 1) await sleep(batchDelayMs);
    }
  }

  private buildSummary(
    options: LearningContentPrewarmOptions,
    essayVersion: string,
    startedAt: Date,
    totals: Record<LearningContentKind, LearningContentPrewarmTotals>,
    records: LearningContentPrewarmRecord[],
    abortedReason?: string,
  ): LearningContentPrewarmSummary {
    return {
      mode: options.apply ? 'apply' : 'dry-run',
      ...(options.task ? { task: options.task } : {}),
      essayVersion,
      startedAt: startedAt.toISOString(),
      finishedAt: new Date().toISOString(),
      ...(abortedReason ? { abortedReason } : {}),
      totals,
      records,
    };
  }
}
