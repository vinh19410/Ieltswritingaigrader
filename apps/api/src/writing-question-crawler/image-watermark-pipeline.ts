// Pure helper module (no NestJS/Mongo dependency): download a YouPass CMS
// image, remove its watermark via the `magick` binary, and upload the clean
// result to Cloudflare R2 under a stable asset-id key. Shared by both the
// live crawler (crawl-writing-questions.service.ts, via
// enrich-with-r2-images.ts) and the manual backfill script
// (scripts/remove-youpass-watermarks-batch.ts) so both use the exact same
// algorithm and R2 key convention.
//
// `execFile` is promisified and invoked on temp files (NOT execSync, NOT
// stdin/stdout piping — async execFile has no `input` option) mirroring the
// proven batch-script pattern. `processYoupassImage` never throws: every
// failure is caught, logged, and reported as `null` so the caller can keep
// the YouPass URL as a per-record fallback instead of aborting the whole run.

import { execFile as execFileCb } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import {
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import {
  IMMUTABLE_CACHE_CONTROL,
  optimizeToWebpBuffer,
  type OptimizeWebpOptions,
  type OptimizeWebpResult,
} from '../scripts/r2-image-optimizer';
import { parseYoupassAssetId } from './parse-youpass-asset-id';

// Large YouPass Task 1 assets (multi-MB JPEG/PNG, up to ~6k px) routinely need
// longer than the original 15s/10s budgets: measured magick alone ~8.8s for a
// 5864×3909 JPEG under light load, and a 12.6MB residual JPEG needed ~73s of
// magick (producing a ~101MB cleaned PNG). Multi-MB downloads also hit
// AbortSignal at 15s (`Request aborted`). Download 60s + magick 120s + R2 60s
// cover the residual backfill evidence from #156/#157.
export const DOWNLOAD_TIMEOUT_MS = 60_000;
export const MAGICK_TIMEOUT_MS = 120_000;
export const R2_TIMEOUT_MS = 60_000;
export const CLEANED_IMAGE_MAX_DIMENSION = 2400;
export const CLEANED_IMAGE_FALLBACK_DIMENSIONS = [2000, 1600] as const;
export const CLEANED_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
// execFile's stdout/stderr buffer cap — irrelevant to the temp-file pattern
// (magick writes to outPath, not stdout) but set generously in case a future
// magick invocation prints diagnostics.
const MAGICK_MAX_BUFFER_BYTES = 10 * 1024 * 1024;

const R2_KEY_PREFIX = 'writing-questions';

export type ExecFileAsync = (
  file: string,
  args: string[],
  options: { timeout: number; maxBuffer: number },
) => Promise<{ stdout: string | Buffer; stderr: string | Buffer }>;

export async function removeYoupassWatermarkBuffer(
  buffer: Buffer,
  execFileAsync: ExecFileAsync,
): Promise<Buffer> {
  const token = randomUUID();
  const inPath = join(tmpdir(), `youpass-wm-in-${token}.png`);
  const outPath = join(tmpdir(), `youpass-wm-out-${token}.png`);
  const tempPaths = [inPath, outPath];

  try {
    await writeFile(inPath, buffer);
    // Watermark youpass là màu #F5F1F1 trên nền #FFFBFB — đổi màu trước khi
    // resize để tránh tạo viền mờ, sau đó thu nhỏ tối đa 2400px, strip metadata
    // và nén PNG level 9 để không phình dung lượng vượt MAX_VISUAL_BYTES (5 MiB).
    await execFileAsync(
      'magick',
      [
        inPath,
        '-fuzz',
        '3%',
        '-fill',
        '#FFFBFB',
        '-opaque',
        '#F5F1F1',
        '-resize',
        `${CLEANED_IMAGE_MAX_DIMENSION}x${CLEANED_IMAGE_MAX_DIMENSION}>`,
        '-strip',
        '-define',
        'png:compression-level=9',
        '-define',
        'png:compression-strategy=1',
        outPath,
      ],
      { timeout: MAGICK_TIMEOUT_MS, maxBuffer: MAGICK_MAX_BUFFER_BYTES },
    );

    let best = await readFile(outPath);
    let currentPath = outPath;

    if (best.length > CLEANED_IMAGE_MAX_BYTES) {
      for (const dim of CLEANED_IMAGE_FALLBACK_DIMENSIONS) {
        const fallbackPath = join(tmpdir(), `youpass-wm-fb-${dim}-${token}.png`);
        tempPaths.push(fallbackPath);
        await execFileAsync(
          'magick',
          [
            currentPath,
            '-resize',
            `${dim}x${dim}>`,
            '-strip',
            '-colors',
            '256',
            '-define',
            'png:compression-level=9',
            fallbackPath,
          ],
          { timeout: MAGICK_TIMEOUT_MS, maxBuffer: MAGICK_MAX_BUFFER_BYTES },
        );
        const candidate = await readFile(fallbackPath);
        if (candidate.length < best.length) {
          best = candidate;
          currentPath = fallbackPath;
        }
        if (best.length <= CLEANED_IMAGE_MAX_BYTES) break;
      }
    }

    return best;
  } finally {
    await Promise.all(tempPaths.map((p) => rm(p, { force: true })));
  }
}

// Narrow surface actually used from `S3Client` — lets tests inject a fake
// object instead of mocking the AWS SDK module.
export interface MinimalS3Client {
  send(
    command: HeadObjectCommand | PutObjectCommand,
    options?: { abortSignal?: AbortSignal },
  ): Promise<unknown>;
}

export interface ImagePipelineConfig {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
  publicUrl: string;
}

export interface ImagePipelineDependencies {
  execFileAsync?: ExecFileAsync;
  fetchImpl?: typeof fetch;
  s3Client?: MinimalS3Client;
  optimizeToWebp?: (buffer: Buffer, options?: OptimizeWebpOptions) => Promise<OptimizeWebpResult>;
}

export interface ProcessYoupassImageResult {
  assetId: string;
  // true when the R2 object already existed (HEAD hit) — the caller uses
  // this to distinguish "freshly processed" from "skipped, already clean"
  // for crawl_runs image stats.
  cached: boolean;
  r2Url: string;
}

export interface ImagePipeline {
  downloadImage(url: string, retries?: number): Promise<Buffer>;
  headR2(key: string): Promise<boolean>;
  processYoupassImage(sourceUrl: string): Promise<ProcessYoupassImageResult | null>;
  removeWatermark(buffer: Buffer): Promise<Buffer>;
  uploadR2(key: string, buffer: Buffer, contentType?: string): Promise<string>;
}

const REQUIRED_ENV_KEYS = [
  'CLOUDFLARE_ACCOUNT_ID',
  'R2_ACCESS_KEY_ID',
  'R2_SECRET_ACCESS_KEY',
  'R2_BUCKET_NAME',
  'R2_PUBLIC_URL',
] as const;

// Framework-agnostic env resolution: both the Nest module (ConfigService.get)
// and the standalone batch script (process.env) supply their own `getEnv`.
// Fails loud with every missing var named at once — a partial R2
// configuration is as broken as no configuration, and a dev/CI env with none
// of these set never calls this function in the first place (the crawler
// only reaches it once it has a YouPass image to process).
export function resolveImagePipelineConfig(
  getEnv: (key: string) => string | undefined,
): ImagePipelineConfig {
  const missing: string[] = [];
  const values: Record<string, string> = {};

  for (const key of REQUIRED_ENV_KEYS) {
    const value = getEnv(key);
    if (!value) {
      missing.push(key);
    } else {
      values[key] = value;
    }
  }

  if (missing.length > 0) {
    throw new Error(
      `Thiếu biến môi trường R2 cho image pipeline: ${missing.join(', ')}. ` +
        'Xem docs/deployment-guide.md (mục R2 setup).',
    );
  }

  return {
    accountId: values.CLOUDFLARE_ACCOUNT_ID,
    accessKeyId: values.R2_ACCESS_KEY_ID,
    secretAccessKey: values.R2_SECRET_ACCESS_KEY,
    bucket: values.R2_BUCKET_NAME,
    publicUrl: values.R2_PUBLIC_URL,
  };
}

export function createImagePipeline(
  config: ImagePipelineConfig,
  dependencies: ImagePipelineDependencies = {},
): ImagePipeline {
  const fetchFn = dependencies.fetchImpl ?? fetch;
  const execFileAsync =
    dependencies.execFileAsync ?? (promisify(execFileCb) as unknown as ExecFileAsync);
  const s3Client: MinimalS3Client =
    dependencies.s3Client ??
    new S3Client({
      region: 'auto',
      endpoint: `https://${config.accountId}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    });

  const optimizeWebp =
    dependencies.optimizeToWebp ??
    ((buf: Buffer) => optimizeToWebpBuffer(buf, { execFileAsync }));

  function buildR2Key(assetId: string): string {
    return `${R2_KEY_PREFIX}/${assetId}.webp`;
  }

  function buildPublicUrl(key: string): string {
    return `${config.publicUrl}/${key}`;
  }

  async function downloadImage(url: string, retries = 1): Promise<Buffer> {
    let lastError: unknown;

    for (let attempt = 0; attempt <= retries; attempt += 1) {
      try {
        const response = await fetchFn(url, {
          signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
        });
        if (!response.ok) {
          throw new Error(`HTTP ${response.status} khi tải ảnh ${url}`);
        }
        return Buffer.from(await response.arrayBuffer());
      } catch (error) {
        lastError = error;
      }
    }

    throw lastError instanceof Error ? lastError : new Error(String(lastError));
  }

  async function removeWatermark(buffer: Buffer): Promise<Buffer> {
    return removeYoupassWatermarkBuffer(buffer, execFileAsync);
  }

  async function headR2(key: string): Promise<boolean> {
    try {
      await s3Client.send(new HeadObjectCommand({ Bucket: config.bucket, Key: key }), {
        abortSignal: AbortSignal.timeout(R2_TIMEOUT_MS),
      });
      return true;
    } catch {
      // Any HEAD failure (404 not found, transient network/API error) is
      // treated as "not cached yet" — fails open toward reprocessing, never
      // toward silently skipping a real miss.
      return false;
    }
  }

  async function uploadR2(
    key: string,
    buffer: Buffer,
    contentType = 'image/webp',
  ): Promise<string> {
    await s3Client.send(
      new PutObjectCommand({
        Bucket: config.bucket,
        Key: key,
        Body: buffer,
        ContentType: contentType,
        CacheControl: IMMUTABLE_CACHE_CONTROL,
      }),
      { abortSignal: AbortSignal.timeout(R2_TIMEOUT_MS) },
    );
    return buildPublicUrl(key);
  }

  async function processYoupassImage(
    sourceUrl: string,
  ): Promise<ProcessYoupassImageResult | null> {
    const assetId = parseYoupassAssetId(sourceUrl);
    if (!assetId) {
      console.error(
        `[image-watermark-pipeline] Không parse được assetId (schema drift?) url=${sourceUrl}`,
      );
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
    } catch (error) {
      console.error(
        `[image-watermark-pipeline] Xử lý ảnh thất bại assetId=${assetId}: ${(error as Error).message}`,
      );
      return null;
    }
  }

  return { downloadImage, headR2, processYoupassImage, removeWatermark, uploadR2 };
}
