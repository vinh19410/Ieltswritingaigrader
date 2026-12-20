// Orchestrator: crawl both YouPass tasks in-memory, merge, guard against
// empty/drifted crawls, upsert as drafts via the shared importer core, report
// same-sourceUrl-diff-hash pairs, then persist a run summary to `crawl_runs`
// (append-only, native driver — no dedicated schema module). Never publishes
// or archives anything; that stays an admin decision.

import { randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { MongoClient } from 'mongodb';
import {
  createInternalApiClient,
  resolveInternalApiConfig,
  type InternalApiClient,
} from '../commands/internal-api-client';
import {
  createInternalWritingQuestionRepository,
  createPresignedYoupassImagePipeline,
} from '../commands/internal-api-repository';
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
import {
  findOrphanCandidates,
  findOrphanCandidatesViaInternalApi,
} from './find-orphan-candidates';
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
// controller, in-process callers) can tell "skipped, another run is active" apart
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
  // In-process mutex: blocks concurrent callers within THIS process (manual
  // admin trigger + any in-process caller). It does NOT block a
  // separate `crawl-writing-questions` CLI process running against the same
  // DB — that cross-process race is accepted risk, backstopped by the unique
  // `contentHash` index (see plan Unresolved questions).
  private running = false;

  constructor(
    @Optional() @Inject(MONGO_CLIENT) private readonly client: MongoClient | undefined,
    private readonly configService: ConfigService,
    @Optional()
    @Inject(IMAGE_PIPELINE_FACTORY)
    private readonly imagePipelineFactory?: ImagePipelineFactory,
  ) {}

  get isRunning(): boolean {
    return this.running;
  }

  async getLastRun(): Promise<CrawlRunSummary | null> {
    if (!this.client) return null;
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

  private resolveInternalApiClient(triggeredBy?: string): InternalApiClient | null {
    const cfg = resolveInternalApiConfig(
      (key) => this.configService.get<string>(key),
      `service:crawl-writing-questions:${triggeredBy ?? 'system'}`,
    );
    return cfg ? createInternalApiClient(cfg) : null;
  }

  private resolveImagePipelineFactory(internalClient: InternalApiClient | null): ImagePipelineFactory {
    if (this.imagePipelineFactory) return this.imagePipelineFactory;
    if (internalClient) {
      return () => {
        const r2PublicUrl = this.configService.get<string>('R2_PUBLIC_URL') ?? '';
        return createPresignedYoupassImagePipeline(internalClient, r2PublicUrl);
      };
    }
    return () =>
      createImagePipeline(resolveImagePipelineConfig((key) => this.configService.get<string>(key)));
  }

  async runCrawl(options: RunCrawlOptions): Promise<CrawlRunSummary> {
    if (this.running) {
      throw new ConcurrentCrawlError();
    }
    this.running = true;
    try {
      const startedAt = new Date();
      const internalClient = this.resolveInternalApiClient(options.triggeredBy);
      const idempotencyKey = `crawl-${options.source}-${startedAt.getTime()}-${randomUUID().slice(0, 8)}`;
      const importConfig = internalClient ? null : this.buildImportConfig();
      let imageStats: ImageStats | undefined;

      let summary: CrawlRunSummary;
      try {
        const task1Records = await crawlYoupass(youpassTask1Config);
        const task2Records = await crawlYoupass(youpassTask2Config);
        const perTask: CrawlRunPerTaskSummary[] = [
          { task: youpassTask1Config.task, read: task1Records.length },
          { task: youpassTask2Config.task, read: task2Records.length },
        ];
        const records = [...task1Records, ...task2Records];

        this.guardEmptyCrawl(records);

        imageStats = await enrichWithR2Images(
          records,
          this.resolveImagePipelineFactory(internalClient),
        );
        guardImageFailureRate(imageStats);

        const repository = internalClient
          ? createInternalWritingQuestionRepository(internalClient)
          : createWritingQuestionRepository(this.requireMongoClient(), importConfig!);

        const result = await runWritingQuestionImportRecords({
          apply: options.apply,
          maxInvalidRate: MAX_INVALID_RATE,
          rawRecords: records as unknown as Record<string, unknown>[],
          repository,
          sourceName: options.source,
        });

        const orphanCandidates = internalClient
          ? await findOrphanCandidatesViaInternalApi(internalClient, result.records)
          : await findOrphanCandidates(this.requireMongoClient(), importConfig!, result.records);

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
        await this.tryWriteRun(internalClient, importConfig?.dbName, failedSummary, idempotencyKey);
        throw error;
      }

      await this.tryWriteRun(internalClient, importConfig?.dbName, summary, idempotencyKey);
      this.logger.log(
        `Crawl run succeeded: read=${summary.read} inserted=${summary.inserted} ` +
          `updated=${summary.updated} orphanCandidates=${summary.orphanCandidates.length}`,
      );
      return summary;
    } finally {
      this.running = false;
    }
  }

  private requireMongoClient(): MongoClient {
    if (!this.client) {
      throw new Error('MongoClient is required when INTERNAL_API_BASE_URL is not configured');
    }
    return this.client;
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

  private async writeRun(
    internalClient: InternalApiClient | null,
    dbName: string | undefined,
    summary: CrawlRunSummary,
    idempotencyKey: string,
  ): Promise<void> {
    if (internalClient) {
      await internalClient.createCrawlRun(
        {
          status: summary.status,
          stats: {
            source: summary.source,
            read: summary.read,
            valid: summary.valid,
            invalid: summary.invalid,
            inserted: summary.inserted,
            updated: summary.updated,
            orphanCandidatesCount: summary.orphanCandidates.length,
            ...(summary.perTask ? { perTask: summary.perTask } : {}),
            ...(summary.triggeredBy ? { triggeredBy: summary.triggeredBy } : {}),
            ...(summary.error ? { error: summary.error } : {}),
            ...(summary.imageStats ? { imageStats: summary.imageStats } : {}),
          },
          orphanCandidates: summary.orphanCandidates,
          startedAt: summary.startedAt.toISOString(),
          finishedAt: summary.finishedAt.toISOString(),
        },
        idempotencyKey,
      );
      return;
    }
    await this.requireMongoClient()
      .db(dbName!)
      .collection(CRAWL_RUNS_COLLECTION)
      .insertOne(summary);
  }

  private async tryWriteRun(
    internalClient: InternalApiClient | null,
    dbName: string | undefined,
    summary: CrawlRunSummary,
    idempotencyKey: string,
  ): Promise<void> {
    try {
      await this.writeRun(internalClient, dbName, summary, idempotencyKey);
    } catch (error) {
      this.logger.error(
        `Failed to persist crawl_runs (status=${summary.status}): ${(error as Error).message}`,
      );
    }
  }
}
