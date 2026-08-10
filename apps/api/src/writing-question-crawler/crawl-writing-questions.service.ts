// Orchestrator: crawl both YouPass tasks in-memory, merge, guard against
// empty/drifted crawls, upsert as drafts via the shared importer core, report
// same-sourceUrl-diff-hash pairs, then persist a run summary to `crawl_runs`
// (append-only, native driver — no dedicated schema module). Never publishes
// or archives anything; that stays an admin decision.

import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { MongoClient } from 'mongodb';
import { MONGO_CLIENT } from '../database/database.constants';
import {
  createWritingQuestionRepository,
} from '../writing-question-importer/writing-question-repository';
import {
  runWritingQuestionImportRecords,
} from '../writing-question-importer/run-writing-question-import';
import {
  defaultWritingQuestionsCollectionName,
  type WritingQuestionImportConfig,
} from '../writing-question-importer/writing-question-import-schema';
import {
  crawlYoupass,
  youpassTask1Config,
  youpassTask2Config,
  type ImporterRecord,
} from './crawl-youpass';
import {
  buildSummary,
  type CrawlRunPerTaskSummary,
  type CrawlRunSummary,
  type ImageStats,
} from './crawl-run-summary';
import { findOrphanCandidates } from './find-orphan-candidates';
import { enrichWithR2Images } from './enrich-with-r2-images';
import { guardImageFailureRate } from './guard-image-failure-rate';
import {
  createImagePipeline,
  resolveImagePipelineConfig,
  type ImagePipeline,
} from './image-watermark-pipeline';

const CRAWL_RUNS_COLLECTION = 'crawl_runs';
// Schema-drift guard: if more than 20% of the crawled records fail
// normalization, the source mapping likely broke — abort before upserting
// junk drafts (see run-writing-question-import.ts guardInvalidRate).
const MAX_INVALID_RATE = 0.2;

// DI token for the (lazy) image-pipeline factory — a plain function type
// can't be resolved by Nest via reflected design:paramtypes, so it needs an
// explicit injection token. See WritingQuestionCrawlerModule for the
// provider: it wires a closure that only reads R2_* env / constructs the R2
// client when actually invoked, so the API can boot without R2 config in
// dev/CI (R2 config is only required once a run actually has a YouPass image
// to process).
export const IMAGE_PIPELINE_FACTORY = Symbol('IMAGE_PIPELINE_FACTORY');
export type ImagePipelineFactory = () => ImagePipeline;

export interface RunCrawlOptions {
  apply: boolean;
  source: string;
  triggeredBy?: string;
}

// Thrown when a run is already in progress. Distinct type so callers (admin
// controller, cron scheduler) can tell "skipped, another run is active" apart
// from a real crawl/import failure.
export class ConcurrentCrawlError extends Error {
  constructor() {
    super('A crawl run is already in progress');
    this.name = 'ConcurrentCrawlError';
  }
}

@Injectable()
export class CrawlWritingQuestionsService {
  private readonly logger = new Logger(CrawlWritingQuestionsService.name);
  // In-process mutex: blocks concurrent callers within THIS process (cron +
  // manual admin trigger + any in-process caller). It does NOT block a
  // separate `crawl-writing-questions` CLI process running against the same
  // DB — that cross-process race is accepted risk, backstopped by the unique
  // `contentHash` index (see plan Unresolved questions).
  private running = false;

  constructor(
    @Inject(MONGO_CLIENT) private readonly client: MongoClient,
    private readonly configService: ConfigService,
    // Optional + defaulted (not just `@Optional()`) so direct `new
    // CrawlWritingQuestionsService(client, configService)` construction —
    // every existing unit test does this, bypassing Nest DI entirely — still
    // gets a working (if R2-unconfigured) factory. Real app wiring always
    // supplies this via the module's IMAGE_PIPELINE_FACTORY provider.
    @Inject(IMAGE_PIPELINE_FACTORY)
    private readonly imagePipelineFactory: ImagePipelineFactory = () =>
      createImagePipeline(resolveImagePipelineConfig((key) => configService.get<string>(key))),
  ) {}

  get isRunning(): boolean {
    return this.running;
  }

  async getLastRun(): Promise<CrawlRunSummary | null> {
    const importConfig = this.buildImportConfig();
    const doc = await this.client
      .db(importConfig.dbName)
      .collection<CrawlRunSummary>(CRAWL_RUNS_COLLECTION)
      .find()
      .sort({ finishedAt: -1 })
      .limit(1)
      .next();
    return doc ?? null;
  }

  async runCrawl(options: RunCrawlOptions): Promise<CrawlRunSummary> {
    // Reject BEFORE the try/finally: a concurrency reject must never write a
    // `failed` crawl_runs record and must never touch (or release) the mutex
    // held by the run that is actually in progress.
    if (this.running) {
      throw new ConcurrentCrawlError();
    }
    // `this.running = true` immediately followed by `try {` — everything that
    // can throw, including `buildImportConfig()` (which calls
    // `configService.getOrThrow` and can throw on missing config), MUST live
    // inside the try. If any of it runs outside the try after `running` is
    // set, a throw skips `finally` and the mutex stays stuck `true` forever
    // (every future run gets rejected as "already in progress").
    this.running = true;
    try {
      const startedAt = new Date();
      const importConfig = this.buildImportConfig();
      // Populated once enrichWithR2Images runs; stays undefined if the crawl
      // fails before reaching the image step (or if it never runs at all,
      // e.g. no YouPass images this run) so both the success and failed
      // summaries can carry whatever image stats were actually gathered.
      let imageStats: ImageStats | undefined;

      let summary: CrawlRunSummary;
      try {
        // Crawl the two tasks sequentially (not concurrently): each task already
        // paginates with a delay, and a single request stream keeps us polite to
        // the source, matching the weekly-cadence locked decision.
        const task1Records = await crawlYoupass(youpassTask1Config);
        const task2Records = await crawlYoupass(youpassTask2Config);
        const perTask: CrawlRunPerTaskSummary[] = [
          { task: youpassTask1Config.task, read: task1Records.length },
          { task: youpassTask2Config.task, read: task2Records.length },
        ];
        const records = [...task1Records, ...task2Records];

        this.guardEmptyCrawl(records);

        // Watermark-removal + R2 upload: mutates YouPass-hosted `imageUrl`s
        // in place (sets `sourceImageUrl` to the original YouPass URL) so
        // the importer core hashes/persists the R2-migrated record with a
        // stable contentHash (see create-writing-question-content-hash.ts).
        // Per-record failures fall back to keeping the YouPass URL; a
        // systemic failure rate aborts the whole run before the upsert.
        imageStats = await enrichWithR2Images(records, this.imagePipelineFactory);
        guardImageFailureRate(imageStats);

        const repository = createWritingQuestionRepository(this.client, importConfig);
        const result = await runWritingQuestionImportRecords({
          apply: options.apply,
          maxInvalidRate: MAX_INVALID_RATE,
          // ImporterRecord is a plain object of known string keys; the importer
          // core accepts arbitrary raw records (it normalizes/validates them).
          rawRecords: records as unknown as Record<string, unknown>[],
          repository,
          sourceName: options.source,
        });

        const orphanCandidates = await findOrphanCandidates(
          this.client,
          importConfig,
          result.records,
        );
        summary = buildSummary({
          startedAt,
          result,
          orphanCandidates,
          status: 'success',
          source: options.source,
          perTask,
          triggeredBy: options.triggeredBy,
          imageStats,
        });
      } catch (error) {
        // The crawl/import itself failed. Log the real error FIRST, then make a
        // best-effort attempt to record the failed run — a secondary crawl_runs
        // write failure (e.g. the same DB outage that caused the crawl to fail)
        // must not replace or mask the original error.
        const message = (error as Error).message;
        this.logger.error(`Crawl run failed: ${message}`);
        const failedSummary = buildSummary({
          startedAt,
          orphanCandidates: [],
          status: 'failed',
          source: options.source,
          error: message,
          triggeredBy: options.triggeredBy,
          imageStats,
        });
        await this.tryWriteRun(importConfig.dbName, failedSummary);
        throw error;
      }

      // Import succeeded and drafts are persisted. Run tracking is best-effort:
      // a crawl_runs write failure here must NOT reclassify a successful run as
      // failed — record it as a warning and still return the success summary.
      await this.tryWriteRun(importConfig.dbName, summary);
      this.logger.log(
        `Crawl run succeeded: read=${summary.read} inserted=${summary.inserted} ` +
          `updated=${summary.updated} orphanCandidates=${summary.orphanCandidates.length}`,
      );
      return summary;
    } finally {
      // Always release, including when the crawl/import throws (rethrown
      // above) — otherwise a single failure would strand every later run.
      this.running = false;
    }
  }

  private guardEmptyCrawl(records: ImporterRecord[]): void {
    if (records.length === 0) {
      throw new Error(
        'Crawl returned 0 records across task1+task2; aborting to avoid a false "no content" state.',
      );
    }
  }

  private buildImportConfig(): WritingQuestionImportConfig {
    return {
      appName: this.configService.get<string>('database.appName') ?? 'writebuddy-api',
      collectionName: defaultWritingQuestionsCollectionName,
      dbName: this.configService.getOrThrow<string>('database.dbName'),
      mongoUri: this.configService.getOrThrow<string>('database.uri'),
      serverSelectionTimeoutMs:
        this.configService.get<number>('database.serverSelectionTimeoutMs') ?? 10_000,
    };
  }

  private async writeRun(dbName: string, summary: CrawlRunSummary): Promise<void> {
    await this.client.db(dbName).collection(CRAWL_RUNS_COLLECTION).insertOne(summary);
  }

  // Best-effort run tracking: never let a crawl_runs write failure mask the
  // original crawl error (failed path) or reclassify a successful run (success
  // path). Log and swallow secondary persistence failures.
  private async tryWriteRun(dbName: string, summary: CrawlRunSummary): Promise<void> {
    try {
      await this.writeRun(dbName, summary);
    } catch (error) {
      this.logger.error(
        `Failed to persist crawl_runs (status=${summary.status}): ${(error as Error).message}`,
      );
    }
  }
}
