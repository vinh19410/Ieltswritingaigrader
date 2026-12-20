import { randomUUID } from 'node:crypto';
import {
  createInternalApiClient,
  resolveInternalApiConfig,
  sanitizeInternalActor,
  type InternalApiClient,
} from './internal-api-client';
import {
  createInternalWritingQuestionRepository,
  createPresignedYoupassImagePipeline,
} from './internal-api-repository';
import {
  buildSummary,
  type CrawlRunPerTaskSummary,
  type CrawlRunSummary,
  type ImageStats,
} from '../writing-question-crawler/crawl-run-summary';
import {
  crawlYoupass,
  youpassTask1Config,
  youpassTask2Config,
  type ImporterRecord,
} from '../writing-question-crawler/crawl-youpass';
import { enrichWithR2Images } from '../writing-question-crawler/enrich-with-r2-images';
import { findOrphanCandidatesViaInternalApi } from '../writing-question-crawler/find-orphan-candidates';
import { guardImageFailureRate } from '../writing-question-crawler/guard-image-failure-rate';
import type { ImagePipeline } from '../writing-question-crawler/image-watermark-pipeline';
import { runWritingQuestionImportRecords } from '../writing-question-importer/run-writing-question-import';

const MAX_INVALID_RATE = 0.2;

export interface RunCrawlYoupassCliDeps {
  crawlTask?: typeof crawlYoupass;
  createApiClient?: (env: Record<string, string | undefined>) => InternalApiClient;
  createImagePipeline?: (client: InternalApiClient, r2PublicUrl: string) => ImagePipeline;
}

function parseApplyFlag(raw: string | undefined): boolean {
  if (!raw) return true;
  const v = raw.trim().toLowerCase();
  return v !== 'false' && v !== '0' && v !== 'no';
}

function toCrawlRunPayload(summary: CrawlRunSummary) {
  return {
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
  };
}

export async function runCrawlYoupassCli(
  env: Record<string, string | undefined> = process.env,
  deps: RunCrawlYoupassCliDeps = {},
): Promise<CrawlRunSummary> {
  const startedAt = new Date();
  const apply = parseApplyFlag(env.CRAWL_APPLY);
  const source = env.CRAWL_SOURCE?.trim() || 'youpass';
  const triggeredBy = env.CRAWL_TRIGGERED_BY?.trim() || env.INTERNAL_ACTOR?.trim() || 'cli-youpass';
  const idempotencyKey =
    env.CRAWL_IDEMPOTENCY_KEY?.trim() || `cli-crawl-youpass-${Date.now()}-${randomUUID().slice(0, 8)}`;

  const apiClient = deps.createApiClient
    ? deps.createApiClient(env)
    : (() => {
        const defaultActor = sanitizeInternalActor(`cli:crawl-youpass:${triggeredBy}`) || 'cli:crawl-youpass';
        const cfg = resolveInternalApiConfig((k) => env[k], defaultActor);
        if (!cfg) throw new Error('INTERNAL_API_BASE_URL and INTERNAL_SERVICE_TOKEN are required');
        return createInternalApiClient(cfg);
      })();

  const r2PublicUrl = env.R2_PUBLIC_URL?.trim() ?? '';
  const crawlFn = deps.crawlTask ?? crawlYoupass;
  const makeImagePipeline = () =>
    deps.createImagePipeline
      ? deps.createImagePipeline(apiClient, r2PublicUrl)
      : createPresignedYoupassImagePipeline(apiClient, r2PublicUrl);

  let imageStats: ImageStats | undefined;
  let summary: CrawlRunSummary;

  try {
    const task1Records = await crawlFn(youpassTask1Config);
    const task2Records = await crawlFn(youpassTask2Config);
    const perTask: CrawlRunPerTaskSummary[] = [
      { task: youpassTask1Config.task, read: task1Records.length },
      { task: youpassTask2Config.task, read: task2Records.length },
    ];
    const records: ImporterRecord[] = [...task1Records, ...task2Records];
    if (records.length === 0) throw new Error('Crawl returned 0 records across task1+task2; aborting.');

    imageStats = await enrichWithR2Images(records, makeImagePipeline);
    guardImageFailureRate(imageStats);

    const result = await runWritingQuestionImportRecords({
      apply,
      maxInvalidRate: MAX_INVALID_RATE,
      rawRecords: records as unknown as Record<string, unknown>[],
      repository: createInternalWritingQuestionRepository(apiClient),
      sourceName: source,
    });
    const orphanCandidates = await findOrphanCandidatesViaInternalApi(apiClient, result.records);
    summary = buildSummary({
      startedAt,
      result,
      orphanCandidates,
      status: 'success',
      source,
      perTask,
      triggeredBy,
      imageStats,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const failed = buildSummary({
      startedAt,
      orphanCandidates: [],
      status: 'failed',
      source,
      error: message,
      triggeredBy,
      imageStats,
    });
    await apiClient.createCrawlRun(toCrawlRunPayload(failed), idempotencyKey).catch((reportErr) => {
      console.error(`[crawl-youpass-cli] Failed to record failed run: ${String(reportErr)}`);
    });
    throw err;
  }

  await apiClient.createCrawlRun(toCrawlRunPayload(summary), idempotencyKey);
  console.log(
    `[crawl-youpass-cli] status=${summary.status} mode=${apply ? 'apply' : 'dry-run'} ` +
      `read=${summary.read} valid=${summary.valid} inserted=${summary.inserted} ` +
      `updated=${summary.updated} orphans=${summary.orphanCandidates.length}`,
  );
  return summary;
}

if (require.main === module) {
  runCrawlYoupassCli().catch((err) => {
    console.error(`[crawl-youpass-cli] Fatal: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  });
}
