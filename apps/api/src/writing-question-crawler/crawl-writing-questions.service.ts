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
import { buildSummary, type CrawlRunPerTaskSummary, type CrawlRunSummary } from './crawl-run-summary';
import { findOrphanCandidates } from './find-orphan-candidates';

const CRAWL_RUNS_COLLECTION = 'crawl_runs';
// Schema-drift guard: if more than 20% of the crawled records fail
// normalization, the source mapping likely broke — abort before upserting
// junk drafts (see run-writing-question-import.ts guardInvalidRate).
const MAX_INVALID_RATE = 0.2;

export interface RunCrawlOptions {
  apply: boolean;
  source: string;
}

@Injectable()
export class CrawlWritingQuestionsService {
  private readonly logger = new Logger(CrawlWritingQuestionsService.name);

  constructor(
    @Inject(MONGO_CLIENT) private readonly client: MongoClient,
    private readonly configService: ConfigService,
  ) {}

  async runCrawl(options: RunCrawlOptions): Promise<CrawlRunSummary> {
    const startedAt = new Date();
    const importConfig = this.buildImportConfig();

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
      summary = buildSummary(
        startedAt,
        result,
        orphanCandidates,
        'success',
        options.source,
        undefined,
        perTask,
      );
    } catch (error) {
      // The crawl/import itself failed. Log the real error FIRST, then make a
      // best-effort attempt to record the failed run — a secondary crawl_runs
      // write failure (e.g. the same DB outage that caused the crawl to fail)
      // must not replace or mask the original error.
      const message = (error as Error).message;
      this.logger.error(`Crawl run failed: ${message}`);
      const failedSummary = buildSummary(
        startedAt,
        undefined,
        [],
        'failed',
        options.source,
        message,
      );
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
