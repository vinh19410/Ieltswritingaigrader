import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve, sep } from 'node:path';
import {
  AbortMultipartUploadCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  PutBucketLifecycleConfigurationCommand,
  PutObjectCommand,
} from '@aws-sdk/client-s3';
import {
  DEFAULT_STALE_TMP_HOURS,
  MAX_VISUAL_BYTES,
  OPTIMIZE_IMAGE_DEFAULT_MIN_BYTES,
} from './r2-bucket-audit-analyzer';
import {
  DEFAULT_MAX_DIMENSION,
  DEFAULT_MIN_SAVINGS_RATIO,
  optimizePngBuffer,
  type ExecFileAsync,
  type ImageEncoderKind,
} from './r2-image-optimizer';
import { buildRecommendedLifecycleRules } from './r2-lifecycle-plan';
import {
  createR2S3Client,
  DEFAULT_R2_BUCKET,
  formatBytes,
  getBucketLifecycleRules,
  listAllR2Objects,
  listIncompleteMultipartUploads,
  loadMongoReferencedKeys,
  loadReferencedKeysFromFile,
  parseCliFlags,
  resolveR2Config,
  runWithConcurrency,
  type MinimalR2S3Client,
  type R2ObjectEntry,
} from './r2-storage-client';

const DELETE_BATCH_SIZE = 1000;

export interface OptimizeCliArgs {
  help: boolean;
  apply: boolean;
  bucket?: string;
  prefix: string;
  cleanupGradingPdfs: boolean;
  cleanupStaleTmp: boolean;
  abortStaleMultipart: boolean;
  cleanupOrphans: boolean;
  optimizeImages: boolean;
  applyLifecycle: boolean;
  onlyOverVisualCap: boolean;
  minBytes: number;
  maxDimension: number;
  palette: boolean;
  ensureUnderVisualCap: boolean;
  minSavingsPct: number;
  encoder: ImageEncoderKind;
  dryRunSample: number;
  staleTmpHours: number;
  staleMultipartHours: number;
  orphanMinAgeHours: number;
  concurrency: number;
  limit?: number;
  backupDir?: string;
  referencedKeysFile?: string;
  referencedKeysFiles: string[];
  checkMongo: boolean;
  reportOut?: string;
}

export interface OptimizeExecutionReport {
  bucket: string;
  mode: 'dry-run' | 'apply';
  deletedKeys: string[];
  deleteErrors: Array<{ key: string; message: string }>;
  abortedMultiparts: Array<{ key: string; uploadId: string }>;
  optimizedImages: Array<{
    key: string;
    originalBytes: number;
    optimizedBytes: number;
    savedBytes: number;
    oldSha256: string;
    newSha256: string;
    strategy?: string;
    underVisualCap: boolean;
    applied: boolean;
  }>;
  skippedImages: Array<{ key: string; reason: string }>;
  lifecycleAddedRuleIds: string[];
  lifecycleApplied: boolean;
  totalBytesReclaimed: number;
  errors: string[];
}

export function parseOptimizeCliArgs(argv: readonly string[]): OptimizeCliArgs {
  const { flags } = parseCliFlags(argv);
  const str = (key: string): string | undefined =>
    typeof flags[key] === 'string' && (flags[key] as string).trim() !== ''
      ? (flags[key] as string).trim()
      : undefined;
  const num = (key: string, fallback: number, allowZero = false): number => {
    const raw = str(key);
    if (raw === undefined) return fallback;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || (allowZero ? parsed < 0 : parsed <= 0)) {
      throw new Error(`Invalid numeric value for --${key}: ${raw}`);
    }
    return Math.floor(parsed);
  };

  const onlyOverVisualCap = Boolean(flags['only-over-visual-cap']);
  const encoderRaw = str('encoder') ?? 'auto';
  if (!['auto', 'magick', 'pillow', 'ffmpeg'].includes(encoderRaw)) {
    throw new Error(`Invalid --encoder: ${encoderRaw}`);
  }

  const referencedKeysFiles: string[] = [];
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--referenced-keys-file' && argv[i + 1] && !argv[i + 1].startsWith('--')) {
      for (const part of argv[i + 1].split(',')) {
        const clean = part.trim();
        if (clean) referencedKeysFiles.push(clean);
      }
      i += 1;
    } else if (token.startsWith('--referenced-keys-file=')) {
      for (const part of token.slice('--referenced-keys-file='.length).split(',')) {
        const clean = part.trim();
        if (clean) referencedKeysFiles.push(clean);
      }
    }
  }

  return {
    help: Boolean(flags.help || flags.h),
    apply: Boolean(flags.apply),
    bucket: str('bucket'),
    prefix: str('prefix') ?? 'writing-questions/',
    cleanupGradingPdfs: Boolean(flags['cleanup-grading-pdfs']),
    cleanupStaleTmp: Boolean(flags['cleanup-stale-tmp']),
    abortStaleMultipart: Boolean(flags['abort-stale-multipart']),
    cleanupOrphans: Boolean(flags['cleanup-orphans']),
    optimizeImages: Boolean(flags['optimize-images']),
    applyLifecycle: Boolean(flags['apply-lifecycle']),
    onlyOverVisualCap,
    minBytes: onlyOverVisualCap
      ? MAX_VISUAL_BYTES
      : num('min-bytes', OPTIMIZE_IMAGE_DEFAULT_MIN_BYTES),
    maxDimension: num('max-dimension', DEFAULT_MAX_DIMENSION),
    palette: Boolean(flags.palette),
    ensureUnderVisualCap: !Boolean(flags['no-visual-cap-fallback']),
    minSavingsPct: num('min-savings-pct', Math.round(DEFAULT_MIN_SAVINGS_RATIO * 100), true),
    encoder: encoderRaw as ImageEncoderKind,
    dryRunSample: num('dry-run-sample', 5, true),
    staleTmpHours: num('stale-tmp-hours', DEFAULT_STALE_TMP_HOURS),
    staleMultipartHours: num('stale-multipart-hours', DEFAULT_STALE_TMP_HOURS),
    orphanMinAgeHours: num('orphan-min-age-hours', DEFAULT_STALE_TMP_HOURS),
    concurrency: num('concurrency', 3),
    limit: str('limit') ? num('limit', 1) : undefined,
    backupDir: str('backup-dir'),
    referencedKeysFile: referencedKeysFiles[0],
    referencedKeysFiles,
    checkMongo: Boolean(flags['check-mongo']),
    reportOut: str('report-out'),
  };
}

export function hasSelectedAction(args: OptimizeCliArgs): boolean {
  return (
    args.cleanupGradingPdfs ||
    args.cleanupStaleTmp ||
    args.abortStaleMultipart ||
    args.cleanupOrphans ||
    args.optimizeImages ||
    args.applyLifecycle
  );
}

export function printOptimizeUsage(): void {
  console.log(`Usage: pnpm --filter @writebuddy/api run r2:optimize [actions] [options]

Safe R2 optimizer & cleaner (DRY-RUN by default; pass --apply to mutate R2).

Actions (select at least one):
  --cleanup-grading-pdfs         Delete retired grading-pdfs/* objects
  --cleanup-stale-tmp            Delete tmp/grading-uploads/* older than --stale-tmp-hours
  --abort-stale-multipart        Abort incomplete multipart uploads older than --stale-multipart-hours
  --cleanup-orphans              Delete unreferenced writing-questions/* (FAIL-CLOSED: requires --referenced-keys-file or --check-mongo)
  --optimize-images              Re-encode oversized PNGs under --prefix (default: writing-questions/)
  --apply-lifecycle              Merge recommended lifecycle rules (abort multipart 7d + expire tmp/grading-uploads/ 1d)

Options:
  --bucket <name>                R2 bucket name (default: R2_BUCKET_NAME or "${DEFAULT_R2_BUCKET}")
  --apply                        Execute mutations (default: dry-run only)
  --backup-dir <dir>             Save original object bytes locally before overwriting/deleting
  --prefix <prefix>              Prefix for --optimize-images (default: "writing-questions/")
  --only-over-visual-cap         Shortcut for --min-bytes ${MAX_VISUAL_BYTES} (5 MiB MAX_VISUAL_BYTES)
  --min-bytes <n>                Minimum PNG size for --optimize-images (default: ${OPTIMIZE_IMAGE_DEFAULT_MIN_BYTES})
  --max-dimension <px>           Max width/height shrink-only cap (default: ${DEFAULT_MAX_DIMENSION})
  --palette                      Use 256-color PNG quantization (lossy; default: lossless PNG)
  --no-visual-cap-fallback       Disable automatic palette/resize fallback when PNG stays > 5 MiB
  --min-savings-pct <n>          Skip overwrite if savings < N% (default: 15)
  --encoder <kind>               auto | magick | pillow | ffmpeg (default: auto)
  --dry-run-sample <n>           Number of largest images to test-compress in dry-run (default: 5)
  --limit <n>                    Cap number of objects processed per action (canary runs)
  --concurrency <n>              Parallel workers for image optimization (default: 3)
  --referenced-keys-file <path>  Active keys/URLs file (JSON, D1 JSON, or newline text)
  --check-mongo                  Load active writing_questions keys from MongoDB
  --report-out <path>            Write JSON execution report
  --help                         Show this help message
`);
}

function writeBackupFile(backupDir: string, key: string, bytes: Buffer): void {
  const baseDir = resolve(backupDir);
  const safeRelative = key.replace(/^\/+/, '');
  const target = resolve(baseDir, safeRelative);
  const prefix = baseDir.endsWith(sep) ? baseDir : `${baseDir}${sep}`;
  if (!target.startsWith(prefix)) {
    throw new Error(`Refusing backup write outside backupDir for key: ${key}`);
  }
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, bytes);
}

async function readBodyToBuffer(body: unknown): Promise<Buffer> {
  if (!body) return Buffer.alloc(0);
  if (Buffer.isBuffer(body)) return body;
  if (body instanceof Uint8Array) return Buffer.from(body);
  const transformable = body as { transformToByteArray?: () => Promise<Uint8Array> };
  if (typeof transformable.transformToByteArray === 'function') {
    return Buffer.from(await transformable.transformToByteArray());
  }
  const chunks: Buffer[] = [];
  for await (const chunk of body as AsyncIterable<Uint8Array | string>) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

async function deleteObjectsBatched(
  client: MinimalR2S3Client,
  bucket: string,
  objects: readonly R2ObjectEntry[],
  apply: boolean,
  backupDir: string | undefined,
  report: OptimizeExecutionReport,
): Promise<void> {
  if (!apply) {
    for (const obj of objects) {
      report.deletedKeys.push(obj.key);
      report.totalBytesReclaimed += obj.size;
    }
    return;
  }

  if (backupDir) {
    for (const obj of objects) {
      const got = (await client.send(new GetObjectCommand({ Bucket: bucket, Key: obj.key }))) as {
        Body?: unknown;
      };
      writeBackupFile(backupDir, obj.key, await readBodyToBuffer(got.Body));
    }
  }

  for (let i = 0; i < objects.length; i += DELETE_BATCH_SIZE) {
    const batch = objects.slice(i, i + DELETE_BATCH_SIZE);
    const res = (await client.send(
      new DeleteObjectsCommand({
        Bucket: bucket,
        Delete: { Objects: batch.map((o) => ({ Key: o.key })) },
      }),
    )) as { Errors?: Array<{ Key?: string; Code?: string; Message?: string }> };

    const failedSet = new Set<string>();
    for (const err of res.Errors ?? []) {
      const key = err.Key ?? '(unknown)';
      failedSet.add(key);
      const message = `${err.Code ?? 'Error'}: ${err.Message ?? 'delete failed'}`;
      report.deleteErrors.push({ key, message });
      report.errors.push(`Delete failed for ${key}: ${message}`);
    }
    for (const obj of batch) {
      if (!failedSet.has(obj.key)) {
        report.deletedKeys.push(obj.key);
        report.totalBytesReclaimed += obj.size;
      }
    }
  }
}

export async function runOptimizeR2Bucket(
  args: OptimizeCliArgs,
  deps: {
    client: MinimalR2S3Client;
    bucket: string;
    referencedKeys?: ReadonlySet<string>;
    now?: Date;
    execFileAsync?: ExecFileAsync;
  },
): Promise<OptimizeExecutionReport> {
  const now = deps.now ?? new Date();
  const report: OptimizeExecutionReport = {
    bucket: deps.bucket,
    mode: args.apply ? 'apply' : 'dry-run',
    deletedKeys: [],
    deleteErrors: [],
    abortedMultiparts: [],
    optimizedImages: [],
    skippedImages: [],
    lifecycleAddedRuleIds: [],
    lifecycleApplied: false,
    totalBytesReclaimed: 0,
    errors: [],
  };

  if (args.cleanupOrphans && (!deps.referencedKeys || deps.referencedKeys.size === 0)) {
    throw new Error(
      '--cleanup-orphans requires a non-empty reference list (--referenced-keys-file or --check-mongo). Refusing to run fail-closed.',
    );
  }

  const needsList =
    args.cleanupGradingPdfs || args.cleanupStaleTmp || args.cleanupOrphans || args.optimizeImages;
  const allObjects = needsList ? await listAllR2Objects(deps.client, deps.bucket) : [];
  const cap = <T>(arr: T[]): T[] => (args.limit !== undefined ? arr.slice(0, args.limit) : arr);

  const toDelete: R2ObjectEntry[] = [];
  if (args.cleanupGradingPdfs) {
    toDelete.push(...cap(allObjects.filter((o) => o.key.startsWith('grading-pdfs/'))));
  }
  if (args.cleanupStaleTmp) {
    const cutoff = now.getTime() - args.staleTmpHours * 3600 * 1000;
    toDelete.push(
      ...cap(
        allObjects.filter(
          (o) =>
            o.key.startsWith('tmp/grading-uploads/') &&
            o.lastModified !== undefined &&
            o.lastModified.getTime() < cutoff,
        ),
      ),
    );
  }
  if (args.cleanupOrphans && deps.referencedKeys) {
    const cutoff = now.getTime() - args.orphanMinAgeHours * 3600 * 1000;
    toDelete.push(
      ...cap(
        allObjects.filter(
          (o) =>
            o.key.startsWith('writing-questions/') &&
            !deps.referencedKeys!.has(o.key) &&
            o.lastModified !== undefined &&
            o.lastModified.getTime() < cutoff,
        ),
      ),
    );
  }
  if (toDelete.length > 0) {
    await deleteObjectsBatched(deps.client, deps.bucket, toDelete, args.apply, args.backupDir, report);
  }

  if (args.abortStaleMultipart) {
    const mp = await listIncompleteMultipartUploads(deps.client, deps.bucket);
    if (!mp.supported) {
      report.errors.push(`Cannot list multipart uploads: ${mp.reason}`);
    } else {
      const cutoff = now.getTime() - args.staleMultipartHours * 3600 * 1000;
      const stale = cap(
        mp.items.filter((u) => u.initiated !== undefined && u.initiated.getTime() < cutoff),
      );
      for (const u of stale) {
        if (args.apply) {
          await deps.client.send(
            new AbortMultipartUploadCommand({
              Bucket: deps.bucket,
              Key: u.key,
              UploadId: u.uploadId,
            }),
          );
        }
        report.abortedMultiparts.push({ key: u.key, uploadId: u.uploadId });
      }
    }
  }

  if (args.optimizeImages) {
    const candidates = allObjects
      .filter((o) => o.key.startsWith(args.prefix) && /\.png$/i.test(o.key) && o.size >= args.minBytes)
      .sort((a, b) => b.size - a.size);
    const targets = args.apply ? cap(candidates) : candidates.slice(0, args.dryRunSample);

    await runWithConcurrency(targets, args.concurrency, async (obj) => {
      try {
        const got = (await deps.client.send(
          new GetObjectCommand({ Bucket: deps.bucket, Key: obj.key }),
        )) as { Body?: unknown; CacheControl?: string };
        const original = await readBodyToBuffer(got.Body);
        const result = await optimizePngBuffer(original, {
          maxDimension: args.maxDimension,
          palette: args.palette,
          ensureUnderVisualCap: args.ensureUnderVisualCap,
          minSavingsRatio: args.minSavingsPct / 100,
          encoder: args.encoder,
          execFileAsync: deps.execFileAsync,
        });

        if (result.status !== 'optimized' || !result.buffer) {
          report.skippedImages.push({ key: obj.key, reason: result.reason ?? result.status });
          return;
        }

        if (args.apply) {
          if (args.backupDir) writeBackupFile(args.backupDir, obj.key, original);
          await deps.client.send(
            new PutObjectCommand({
              Bucket: deps.bucket,
              Key: obj.key,
              Body: result.buffer,
              ContentType: 'image/png',
              ...(got.CacheControl ? { CacheControl: got.CacheControl } : {}),
            }),
          );
        }

        const underVisualCap = result.optimizedBytes <= MAX_VISUAL_BYTES;
        const pct = result.originalBytes > 0
          ? ((result.savedBytes / result.originalBytes) * 100).toFixed(1)
          : '0.0';
        console.log(
          `  ✓ ${obj.key}: ${formatBytes(result.originalBytes)} -> ${formatBytes(result.optimizedBytes)} (-${pct}%, ${result.strategy ?? 'lossless'})${underVisualCap ? '' : ' [⚠ > 5 MiB]'}`,
        );

        report.optimizedImages.push({
          key: obj.key,
          originalBytes: result.originalBytes,
          optimizedBytes: result.optimizedBytes,
          savedBytes: result.savedBytes,
          oldSha256: result.originalSha256,
          newSha256: result.optimizedSha256,
          strategy: result.strategy,
          underVisualCap,
          applied: args.apply,
        });
        report.totalBytesReclaimed += result.savedBytes;
      } catch (err) {
        report.errors.push(
          `Optimize failed for ${obj.key}: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    });
  }

  if (args.applyLifecycle) {
    const current = await getBucketLifecycleRules(deps.client, deps.bucket);
    if (!current.supported) {
      report.errors.push(`Cannot read lifecycle rules: ${current.reason}`);
    } else {
      const plan = buildRecommendedLifecycleRules(current.items);
      report.lifecycleAddedRuleIds = plan.addedRuleIds;
      if (plan.changed && args.apply) {
        await deps.client.send(
          new PutBucketLifecycleConfigurationCommand({
            Bucket: deps.bucket,
            LifecycleConfiguration: { Rules: plan.finalRules },
          }),
        );
        report.lifecycleApplied = true;
      }
    }
  }

  return report;
}

async function main(): Promise<void> {
  const args = parseOptimizeCliArgs(process.argv.slice(2));
  if (args.help) {
    printOptimizeUsage();
    return;
  }
  if (!hasSelectedAction(args)) {
    printOptimizeUsage();
    console.error('[r2:optimize] Error: select at least one action flag.');
    process.exit(2);
  }

  const config = resolveR2Config(process.env, args.bucket);
  const client = createR2S3Client(config);

  const referencedKeys = new Set<string>();
  const refFiles =
    args.referencedKeysFiles.length > 0
      ? args.referencedKeysFiles
      : args.referencedKeysFile
        ? [args.referencedKeysFile]
        : [];
  for (const refFile of refFiles) {
    for (const key of loadReferencedKeysFromFile(refFile)) referencedKeys.add(key);
  }
  if (args.checkMongo) {
    for (const key of await loadMongoReferencedKeys(process.env)) referencedKeys.add(key);
  }

  const report = await runOptimizeR2Bucket(args, {
    client,
    bucket: config.bucket,
    referencedKeys: referencedKeys.size > 0 ? referencedKeys : undefined,
  });

  console.log(
    `[r2:optimize] mode=${report.mode} bucket=${report.bucket} deleted=${report.deletedKeys.length} abortedMultipart=${report.abortedMultiparts.length} optimizedImages=${report.optimizedImages.length} lifecycleAdded=${report.lifecycleAddedRuleIds.length} reclaimed=${formatBytes(report.totalBytesReclaimed)} errors=${report.errors.length}`,
  );
  if (report.optimizedImages.length > 0) {
    console.log(
      '[r2:optimize] Lưu ý: các ảnh writing-questions/* đã đổi bytes/SHA-256 sẽ làm visualContentHash thay đổi và tự tái tạo cache learning surface ở lần đọc kế tiếp.',
    );
  }
  if (args.reportOut) {
    mkdirSync(dirname(args.reportOut), { recursive: true });
    writeFileSync(args.reportOut, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    console.log(`[r2:optimize] Saved report -> ${args.reportOut}`);
  }
  if (report.errors.length > 0) {
    for (const err of report.errors) console.error(`  ✗ ${err}`);
    process.exit(1);
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error(`[r2:optimize] Error: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  });
}
