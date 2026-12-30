import { execFile as execFileCb } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import type {
  InternalUploadPresignContentType,
  InternalWritingQuestionItem,
} from '@writebuddy/contracts';
import {
  IMMUTABLE_CACHE_CONTROL,
  optimizeToWebpBuffer,
  type OptimizeWebpOptions,
  type OptimizeWebpResult,
} from '../scripts/r2-image-optimizer';
import type {
  ExecFileAsync,
  ImagePipeline,
  ProcessYoupassImageResult,
} from '../writing-question-crawler/image-watermark-pipeline';
import { parseYoupassAssetId } from '../writing-question-crawler/parse-youpass-asset-id';
import type { WritingQuestionRepositoryPort } from '../writing-question-importer/writing-question-repository';
import type { HashedWritingQuestionRecord } from '../writing-question-importer/writing-question-import-schema';
import type { InternalApiClient } from './internal-api-client';

const DOWNLOAD_TIMEOUT_MS = 60_000;
const MAGICK_TIMEOUT_MS = 120_000;
const R2_TIMEOUT_MS = 60_000;
const MAGICK_MAX_BUFFER_BYTES = 10 * 1024 * 1024;
const R2_KEY_PREFIX = 'writing-questions';

export interface PresignedImagePipelineDeps {
  execFileAsync?: ExecFileAsync;
  fetchImpl?: typeof fetch;
  optimizeToWebp?: (buffer: Buffer, options?: OptimizeWebpOptions) => Promise<OptimizeWebpResult>;
}

export function mapHashedRecordToInternalItem(
  record: HashedWritingQuestionRecord,
): InternalWritingQuestionItem {
  const meta: Record<string, unknown> = {
    sourceName: record.sourceName,
    ...(record.difficulty ? { difficulty: record.difficulty } : {}),
    ...(record.sampleAnswer ? { sampleAnswer: record.sampleAnswer } : {}),
    ...(record.sourceImageUrl ? { sourceImageUrl: record.sourceImageUrl } : {}),
  };

  return {
    contentHash: record.contentHash,
    task: record.task,
    type: record.type,
    status: record.status,
    title: record.title,
    promptText: record.prompt,
    sourceUrl: record.sourceUrl ?? null,
    sourceImageUrl: record.imageUrl ?? null,
    tags: record.tags,
    meta,
    rawPayload: record.rawPayload,
  };
}

export function createInternalWritingQuestionRepository(
  client: Pick<InternalApiClient, 'lookupExistingContentHashes' | 'batchUpsertWritingQuestions'>,
): WritingQuestionRepositoryPort {
  return {
    ensureIndexes: async () => undefined,
    findExistingContentHashes: (hashes) => client.lookupExistingContentHashes(hashes),
    upsertWritingQuestions: async (records) => {
      if (records.length === 0) return { inserted: 0, updated: 0 };
      const items = records.map(mapHashedRecordToInternalItem);
      const res = await client.batchUpsertWritingQuestions(items);
      return { inserted: res.inserted, updated: res.updated };
    },
  };
}

/**
 * Image watermark-removal + R2 upload pipeline using `/internal/uploads/presign`.
 * Zero `@aws-sdk/client-s3` dependency and zero R2 S3 credentials required in CI.
 */
export function createPresignedYoupassImagePipeline(
  client: Pick<InternalApiClient, 'uploadImageViaPresign'>,
  r2PublicUrl: string,
  deps: PresignedImagePipelineDeps = {},
): ImagePipeline {
  const publicBase = r2PublicUrl.trim().replace(/\/+$/, '');
  if (!publicBase) {
    throw new Error('R2_PUBLIC_URL is required for presigned YouPass image pipeline');
  }

  const fetchFn = deps.fetchImpl ?? fetch;
  const execFileAsync =
    deps.execFileAsync ?? (promisify(execFileCb) as unknown as ExecFileAsync);
  const optimizeWebp =
    deps.optimizeToWebp ??
    ((buf: Buffer) => optimizeToWebpBuffer(buf, { execFileAsync }));

  const buildR2Key = (assetId: string): string => `${R2_KEY_PREFIX}/${assetId}.webp`;
  const buildPublicUrl = (key: string): string => `${publicBase}/${key}`;

  async function downloadImage(url: string, retries = 1): Promise<Buffer> {
    let lastError: unknown;
    for (let attempt = 0; attempt <= retries; attempt += 1) {
      try {
        const res = await fetchFn(url, { signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS) });
        if (!res.ok) throw new Error(`HTTP ${res.status} downloading ${url}`);
        return Buffer.from(await res.arrayBuffer());
      } catch (err) {
        lastError = err;
      }
    }
    throw lastError instanceof Error ? lastError : new Error(String(lastError));
  }

  async function removeWatermark(buffer: Buffer): Promise<Buffer> {
    const token = randomUUID();
    const inPath = join(tmpdir(), `youpass-wm-in-${token}.png`);
    const outPath = join(tmpdir(), `youpass-wm-out-${token}.png`);
    try {
      await writeFile(inPath, buffer);
      await execFileAsync(
        'magick',
        [inPath, '-fuzz', '3%', '-fill', '#FFFBFB', '-opaque', '#F5F1F1', outPath],
        { timeout: MAGICK_TIMEOUT_MS, maxBuffer: MAGICK_MAX_BUFFER_BYTES },
      );
      return await readFile(outPath);
    } finally {
      await rm(inPath, { force: true });
      await rm(outPath, { force: true });
    }
  }

  async function headR2(key: string): Promise<boolean> {
    try {
      const res = await fetchFn(buildPublicUrl(key), {
        method: 'HEAD',
        signal: AbortSignal.timeout(R2_TIMEOUT_MS),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  async function uploadR2(
    key: string,
    buffer: Buffer,
    contentType: InternalUploadPresignContentType = 'image/webp',
  ): Promise<string> {
    const uploaded = await client.uploadImageViaPresign(
      key,
      buffer,
      contentType,
      IMMUTABLE_CACHE_CONTROL,
    );
    return uploaded.publicUrl ?? buildPublicUrl(key);
  }

  async function processYoupassImage(sourceUrl: string): Promise<ProcessYoupassImageResult | null> {
    const assetId = parseYoupassAssetId(sourceUrl);
    if (!assetId) {
      console.error(`[presigned-image-pipeline] Cannot parse assetId url=${sourceUrl}`);
      return null;
    }

    const key = buildR2Key(assetId);
    try {
      if (await headR2(key)) {
        return { assetId, cached: true, r2Url: buildPublicUrl(key) };
      }
      const original = await downloadImage(sourceUrl);
      const cleaned = await removeWatermark(original);
      const optimized = await optimizeWebp(cleaned);
      if (optimized.status !== 'optimized' || !optimized.buffer) {
        throw new Error(optimized.reason ?? 'WebP optimization failed');
      }
      const r2Url = await uploadR2(key, optimized.buffer, 'image/webp');
      return { assetId, cached: false, r2Url };
    } catch (err) {
      console.error(
        `[presigned-image-pipeline] Failed assetId=${assetId}: ${err instanceof Error ? err.message : String(err)}`,
      );
      return null;
    }
  }

  return { downloadImage, headR2, processYoupassImage, removeWatermark, uploadR2 };
}
