import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { GetObjectCommand, HeadObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import {
  DEFAULT_WEBP_MAX_DIMENSION,
  IMMUTABLE_CACHE_CONTROL,
  optimizeToWebpBuffer,
  type ExecFileAsync,
} from './r2-image-optimizer';
import {
  createR2S3Client,
  DEFAULT_R2_BUCKET,
  formatBytes,
  listAllR2Objects,
  normalizeReferencedKey,
  parseCliFlags,
  resolveR2Config,
  runWithConcurrency,
  type MinimalR2S3Client,
} from './r2-storage-client';

export interface D1QuestionImageRow {
  id: string;
  task: 'task1' | 'task2' | string;
  source_image_url: string | null;
  meta_json: string | null;
  visual_inventory_json?: string | null;
}

export interface WebpMigrationManifestEntry {
  oldKey: string;
  newKey: string;
  oldUrl: string;
  newUrl: string;
  oldBytes: number;
  newBytes: number;
  mode: 'lossless' | 'lossy' | 'existing';
  sha256?: string;
}

export interface WebpMigrationManifest {
  bucket: string;
  publicUrl: string;
  generatedAt: string;
  mode: 'dry-run' | 'apply';
  entries: WebpMigrationManifestEntry[];
  skipped: Array<{ key: string; reason: string }>;
  errors: string[];
}

export interface MigrateTask1WebpCliArgs {
  help: boolean;
  apply: boolean;
  force: boolean;
  uploadWebp: boolean;
  generateD1Sql: boolean;
  bucket?: string;
  publicUrl: string;
  d1QuestionsFile?: string;
  manifest?: string;
  manifestOut?: string;
  sqlOut?: string;
  sampleOutDir?: string;
  dryRunSample: number;
  maxDimension: number;
  concurrency: number;
  limit?: number;
}

const DEFAULT_PUBLIC_URL = 'https://cms.writebuddy.io.vn';
const NON_WEBP_IMAGE_KEY_RE = /\.(png|jpe?g)$/i;

export function formatUnknownError(err: unknown): string {
  if (err instanceof AggregateError) {
    const sub = err.errors
      .map((item) => formatUnknownError(item))
      .filter((msg) => msg.length > 0);
    const prefix = err.message ? `${err.message}: ` : '';
    return sub.length > 0 ? `${prefix}AggregateError(${sub.join('; ')})` : 'AggregateError';
  }
  if (err && typeof err === 'object') {
    const e = err as {
      name?: string;
      message?: string;
      code?: string;
      Code?: string;
      $metadata?: { httpStatusCode?: number };
    };
    const status = e.$metadata?.httpStatusCode;
    const code = e.code || e.Code;
    const msg = typeof e.message === 'string' ? e.message.trim() : '';
    const parts = [
      code && !msg.includes(code) ? code : '',
      msg || (e.name && e.name !== 'Error' ? e.name : ''),
      status ? `HTTP ${status}` : '',
    ].filter(Boolean);
    if (parts.length > 0) return parts.join(' ');
  }
  return String(err);
}

export function isS3NotFoundError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as {
    name?: string;
    code?: string;
    Code?: string;
    $metadata?: { httpStatusCode?: number };
  };
  if (e.$metadata?.httpStatusCode === 404) return true;
  const tag = String(e.Code ?? e.code ?? e.name ?? '');
  return tag === 'NotFound' || tag === 'NoSuchKey' || tag === '404';
}

function isNonRetryableS3Error(err: unknown): boolean {
  if (isS3NotFoundError(err)) return true;
  if (!err || typeof err !== 'object') return false;
  const status = (err as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
  return status === 400 || status === 401 || status === 403;
}

async function retryS3Operation<T>(
  fn: () => Promise<T>,
  options: { retries?: number; baseDelayMs?: number } = {},
): Promise<T> {
  const retries = options.retries ?? 3;
  const baseDelayMs = options.baseDelayMs ?? 1000;
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (attempt >= retries || isNonRetryableS3Error(err)) {
        throw err;
      }
      const delayMs = baseDelayMs * 2 ** attempt;
      if (delayMs > 0) {
        await new Promise((resolveDelay) => setTimeout(resolveDelay, delayMs));
      }
    }
  }
  throw lastErr;
}

export function parseMigrateTask1WebpArgs(argv: readonly string[]): MigrateTask1WebpCliArgs {
  const { flags } = parseCliFlags(argv);
  const str = (key: string): string | undefined =>
    typeof flags[key] === 'string' && (flags[key] as string).trim() !== ''
      ? (flags[key] as string).trim()
      : undefined;
  const num = (key: string, fallback: number): number => {
    const raw = str(key);
    if (raw === undefined) return fallback;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      throw new Error(`Invalid numeric value for --${key}: ${raw}`);
    }
    return Math.floor(parsed);
  };

  return {
    help: Boolean(flags.help || flags.h),
    apply: Boolean(flags.apply),
    force: Boolean(flags.force),
    uploadWebp: Boolean(flags['upload-webp']),
    generateD1Sql: Boolean(flags['generate-d1-sql']),
    bucket: str('bucket'),
    publicUrl: (str('public-url') ?? DEFAULT_PUBLIC_URL).replace(/\/+$/, ''),
    d1QuestionsFile: str('d1-questions-file'),
    manifest: str('manifest'),
    manifestOut: str('manifest-out'),
    sqlOut: str('sql-out'),
    sampleOutDir: str('sample-out-dir'),
    dryRunSample: num('dry-run-sample', 10),
    maxDimension: num('max-dimension', DEFAULT_WEBP_MAX_DIMENSION),
    concurrency: num('concurrency', 4),
    limit: str('limit') ? num('limit', 1) : undefined,
  };
}

export function loadD1QuestionRowsFromFile(filePath: string): D1QuestionImageRow[] {
  const raw = JSON.parse(readFileSync(filePath, 'utf8')) as unknown;
  let rows: unknown[] = [];
  if (Array.isArray(raw)) {
    if (raw.length > 0 && typeof raw[0] === 'object' && raw[0] !== null && Array.isArray((raw[0] as { results?: unknown }).results)) {
      for (const batch of raw as Array<{ results?: unknown[] }>) {
        if (Array.isArray(batch.results)) rows.push(...batch.results);
      }
    } else {
      rows = raw;
    }
  } else if (raw && typeof raw === 'object' && Array.isArray((raw as { results?: unknown[] }).results)) {
    rows = (raw as { results: unknown[] }).results;
  }

  return rows
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      id: String(item.id ?? ''),
      task: String(item.task ?? ''),
      source_image_url: typeof item.source_image_url === 'string' ? item.source_image_url : null,
      meta_json: typeof item.meta_json === 'string' ? item.meta_json : null,
      visual_inventory_json:
        typeof item.visual_inventory_json === 'string' ? item.visual_inventory_json : null,
    }))
    .filter((row) => row.id.length > 0);
}

export function toWebpKey(oldKey: string): string {
  return oldKey.replace(NON_WEBP_IMAGE_KEY_RE, '.webp');
}

function sqlString(value: string): string {
  return `'${value.replaceAll("'", "''")}'`;
}

function sqlNullableString(value: string | null): string {
  return value === null ? 'NULL' : sqlString(value);
}

function parseMetaObject(metaJson: string | null): Record<string, unknown> | null {
  if (!metaJson) return null;
  try {
    const parsed: unknown = JSON.parse(metaJson);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return { ...(parsed as Record<string, unknown>) };
    }
  } catch {
    // Keep original if unparseable.
  }
  return null;
}

export interface GenerateD1SqlResult {
  sql: string;
  task2Cleared: number;
  task1Migrated: number;
  task1InventoriesCleared: number;
  unmappedTask1Urls: string[];
}

/**
 * Generates standalone D1 SQL UPDATE statements (NO explicit BEGIN TRANSACTION,
 * which Cloudflare D1 remote `--file` rejects).
 * - Task 2: clears `source_image_url`, removes `imageUrl` and `sourceImageUrl` from `meta_json`.
 * - Task 1: updates `source_image_url` & `meta_json.imageUrl` to `.webp`, preserves `meta_json.sourceImageUrl`,
 *   and sets `visual_inventory_json = NULL` so existing inventories regenerate cleanly.
 */
export function generateD1MigrationSql(
  rows: readonly D1QuestionImageRow[],
  manifestEntries: readonly WebpMigrationManifestEntry[],
  options: { publicUrl: string; now?: Date; failOnUnmapped?: boolean },
): GenerateD1SqlResult {
  const publicPrefix = options.publicUrl.replace(/\/+$/, '');
  const nowIso = (options.now ?? new Date()).toISOString();
  if (nowIso.length !== 24 || !nowIso.endsWith('Z')) {
    throw new Error(`Invalid UTC24 timestamp: ${nowIso}`);
  }

  const byOldUrl = new Map<string, WebpMigrationManifestEntry>();
  const byOldKey = new Map<string, WebpMigrationManifestEntry>();
  for (const entry of manifestEntries) {
    byOldUrl.set(entry.oldUrl, entry);
    byOldKey.set(entry.oldKey, entry);
  }

  const statements: string[] = [];
  let task2Cleared = 0;
  let task1Migrated = 0;
  let task1InventoriesCleared = 0;
  const unmappedTask1Urls: string[] = [];

  for (const row of rows) {
    if (row.task === 'task2' && row.source_image_url) {
      const meta = parseMetaObject(row.meta_json);
      let nextMetaJson = row.meta_json;
      if (meta) {
        delete meta.imageUrl;
        delete meta.sourceImageUrl;
        nextMetaJson = JSON.stringify(meta);
      }
      statements.push(
        `UPDATE writing_questions SET source_image_url = NULL, meta_json = ${sqlNullableString(nextMetaJson)}, updated_at = ${sqlString(nowIso)} WHERE id = ${sqlString(row.id)} AND task = 'task2';`,
      );
      task2Cleared += 1;
      continue;
    }

    if (row.task === 'task1' && row.source_image_url) {
      const url = row.source_image_url.trim();
      if (!url.startsWith(`${publicPrefix}/writing-questions/`)) continue;
      if (/\.webp$/i.test(url)) continue;

      const key = normalizeReferencedKey(url);
      const entry = byOldUrl.get(url) ?? (key ? byOldKey.get(key) : undefined);
      if (!entry) {
        unmappedTask1Urls.push(url);
        continue;
      }

      const meta = parseMetaObject(row.meta_json);
      let nextMetaJson = row.meta_json;
      if (meta) {
        meta.imageUrl = entry.newUrl;
        nextMetaJson = JSON.stringify(meta);
      }
      if (row.visual_inventory_json) task1InventoriesCleared += 1;

      statements.push(
        `UPDATE writing_questions SET source_image_url = ${sqlString(entry.newUrl)}, meta_json = ${sqlNullableString(nextMetaJson)}, visual_inventory_json = NULL, updated_at = ${sqlString(nowIso)} WHERE id = ${sqlString(row.id)} AND task = 'task1';`,
      );
      task1Migrated += 1;
    }
  }

  if ((options.failOnUnmapped ?? true) && unmappedTask1Urls.length > 0) {
    throw new Error(
      `Refusing to generate D1 SQL: ${unmappedTask1Urls.length} Task 1 URL(s) missing from manifest (first: ${unmappedTask1Urls[0]})`,
    );
  }

  return {
    sql: statements.length > 0 ? `${statements.join('\n')}\n` : '',
    task2Cleared,
    task1Migrated,
    task1InventoriesCleared,
    unmappedTask1Urls,
  };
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

export async function runUploadTask1Webp(
  args: MigrateTask1WebpCliArgs,
  rows: readonly D1QuestionImageRow[],
  deps: {
    client: MinimalR2S3Client;
    bucket: string;
    execFileAsync?: ExecFileAsync;
    now?: Date;
    retryBaseDelayMs?: number;
  },
): Promise<WebpMigrationManifest> {
  const publicPrefix = args.publicUrl.replace(/\/+$/, '');
  const task1Keys = new Set<string>();
  for (const row of rows) {
    if (row.task !== 'task1' || !row.source_image_url) continue;
    const url = row.source_image_url.trim();
    if (!url.startsWith(`${publicPrefix}/writing-questions/`)) continue;
    const key = normalizeReferencedKey(url);
    if (key && NON_WEBP_IMAGE_KEY_RE.test(key)) {
      task1Keys.add(key);
    }
  }

  const allObjects = await listAllR2Objects(deps.client, deps.bucket, 'writing-questions/');
  const sizeByKey = new Map<string, number>();
  for (const obj of allObjects) sizeByKey.set(obj.key, obj.size);

  const sortedKeys = [...task1Keys].sort(
    (a, b) => (sizeByKey.get(b) ?? 0) - (sizeByKey.get(a) ?? 0),
  );
  const capped = args.limit !== undefined ? sortedKeys.slice(0, args.limit) : sortedKeys;
  const targets = args.apply ? capped : capped.slice(0, args.dryRunSample);

  const manifest: WebpMigrationManifest = {
    bucket: deps.bucket,
    publicUrl: publicPrefix,
    generatedAt: (deps.now ?? new Date()).toISOString(),
    mode: args.apply ? 'apply' : 'dry-run',
    entries: [],
    skipped: [],
    errors: [],
  };

  const retryOpts = { retries: 3, baseDelayMs: deps.retryBaseDelayMs ?? 1000 };
  let doneCount = 0;
  let uploadedCount = 0;
  let existingCount = 0;

  await runWithConcurrency(targets, args.concurrency, async (oldKey) => {
    const newKey = toWebpKey(oldKey);
    const oldUrl = `${publicPrefix}/${oldKey}`;
    const newUrl = `${publicPrefix}/${newKey}`;

    try {
      if (args.apply && !args.force) {
        try {
          const head = (await retryS3Operation(
            () => deps.client.send(new HeadObjectCommand({ Bucket: deps.bucket, Key: newKey })),
            retryOpts,
          )) as { ContentLength?: number };
          manifest.entries.push({
            oldKey,
            newKey,
            oldUrl,
            newUrl,
            oldBytes: sizeByKey.get(oldKey) ?? 0,
            newBytes: Number(head.ContentLength ?? 0),
            mode: 'existing',
          });
          existingCount += 1;
          return;
        } catch (headErr) {
          if (!isS3NotFoundError(headErr)) {
            throw headErr;
          }
          // Not uploaded yet; proceed.
        }
      }

      const got = (await retryS3Operation(
        () => deps.client.send(new GetObjectCommand({ Bucket: deps.bucket, Key: oldKey })),
        retryOpts,
      )) as { Body?: unknown };
      const original = await readBodyToBuffer(got.Body);
      const optimized = await optimizeToWebpBuffer(original, {
        maxDimension: args.maxDimension,
        execFileAsync: deps.execFileAsync,
      });

      if (optimized.status !== 'optimized' || !optimized.buffer) {
        manifest.skipped.push({ key: oldKey, reason: optimized.reason ?? optimized.status });
        return;
      }

      if (args.sampleOutDir) {
        const base = oldKey.split('/').pop() ?? 'sample';
        const sampleDir = resolve(args.sampleOutDir);
        mkdirSync(sampleDir, { recursive: true });
        writeFileSync(join(sampleDir, base), original);
        writeFileSync(join(sampleDir, toWebpKey(base)), optimized.buffer);
      }

      if (args.apply) {
        await retryS3Operation(
          () =>
            deps.client.send(
              new PutObjectCommand({
                Bucket: deps.bucket,
                Key: newKey,
                Body: optimized.buffer,
                ContentType: 'image/webp',
                CacheControl: IMMUTABLE_CACHE_CONTROL,
              }),
            ),
          retryOpts,
        );
      }

      manifest.entries.push({
        oldKey,
        newKey,
        oldUrl,
        newUrl,
        oldBytes: optimized.originalBytes,
        newBytes: optimized.optimizedBytes,
        mode: optimized.mode ?? 'lossy',
        sha256: optimized.optimizedSha256,
      });
      uploadedCount += 1;
    } catch (err) {
      manifest.errors.push(`Failed ${oldKey}: ${formatUnknownError(err)}`);
    } finally {
      doneCount += 1;
      if (targets.length > 10 && (doneCount % 25 === 0 || doneCount === targets.length)) {
        console.log(
          `[r2:migrate-task1-webp] progress ${doneCount}/${targets.length} (uploaded=${uploadedCount} existing=${existingCount} errors=${manifest.errors.length})`,
        );
      }
    }
  });

  return manifest;
}

function printUsage(): void {
  console.log(`Usage: pnpm --filter @writebuddy/api run r2:migrate-task1-webp [action] [options]

Zero-downtime Task 1 -> WebP R2 uploader & D1 SQL generator (DRY-RUN by default).

Actions:
  --upload-webp                  Convert & upload Task 1 images to parallel .webp keys (keeps old files)
  --generate-d1-sql              Generate standalone D1 UPDATE SQL for Task 2 clear + Task 1 .webp switch

Options:
  --d1-questions-file <path>     JSON export from D1 writing_questions (required)
  --bucket <name>                R2 bucket name (default: R2_BUCKET_NAME or "${DEFAULT_R2_BUCKET}")
  --public-url <url>             Public R2 base URL (default: "${DEFAULT_PUBLIC_URL}")
  --apply                        Upload .webp files to R2 (default: dry-run sample only)
  --force                        Re-upload .webp even if target key already exists
  --dry-run-sample <n>           Number of largest Task 1 images to test in dry-run (default: 10)
  --sample-out-dir <dir>         Save before/after sample images locally for legibility review
  --max-dimension <px>           Shrink-only max width/height (default: ${DEFAULT_WEBP_MAX_DIMENSION})
  --concurrency <n>              Parallel workers (default: 4)
  --limit <n>                    Cap number of images processed
  --manifest-out <path>          Write upload manifest JSON
  --manifest <path>              Read upload manifest JSON (for --generate-d1-sql)
  --sql-out <path>               Write generated D1 SQL file (for --generate-d1-sql)
  --help                         Show this help message
`);
}

async function main(): Promise<void> {
  const args = parseMigrateTask1WebpArgs(process.argv.slice(2));
  if (args.help) {
    printUsage();
    return;
  }
  if (!args.uploadWebp && !args.generateD1Sql) {
    printUsage();
    console.error('[r2:migrate-task1-webp] Error: select --upload-webp or --generate-d1-sql.');
    process.exit(2);
  }
  if (!args.d1QuestionsFile) {
    console.error('[r2:migrate-task1-webp] Error: --d1-questions-file is required.');
    process.exit(2);
  }

  const rows = loadD1QuestionRowsFromFile(args.d1QuestionsFile);

  if (args.uploadWebp) {
    const config = resolveR2Config(process.env, args.bucket);
    const client = createR2S3Client(config);
    const manifest = await runUploadTask1Webp(args, rows, { client, bucket: config.bucket });

    const totalOld = manifest.entries.reduce((sum, e) => sum + e.oldBytes, 0);
    const totalNew = manifest.entries.reduce((sum, e) => sum + e.newBytes, 0);
    console.log(
      `[r2:migrate-task1-webp] mode=${manifest.mode} bucket=${manifest.bucket} converted=${manifest.entries.length} skipped=${manifest.skipped.length} errors=${manifest.errors.length} before=${formatBytes(totalOld)} after=${formatBytes(totalNew)}`,
    );
    if (args.manifestOut) {
      mkdirSync(dirname(args.manifestOut), { recursive: true });
      writeFileSync(args.manifestOut, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
      console.log(`[r2:migrate-task1-webp] Saved manifest -> ${args.manifestOut}`);
    }
    if (manifest.errors.length > 0) {
      for (const err of manifest.errors) console.error(`  ✗ ${err}`);
      process.exit(1);
    }
  }

  if (args.generateD1Sql) {
    if (!args.manifest || !args.sqlOut) {
      console.error('[r2:migrate-task1-webp] Error: --generate-d1-sql requires --manifest and --sql-out.');
      process.exit(2);
    }
    const manifest = JSON.parse(readFileSync(args.manifest, 'utf8')) as WebpMigrationManifest;
    const result = generateD1MigrationSql(rows, manifest.entries, { publicUrl: args.publicUrl });
    mkdirSync(dirname(args.sqlOut), { recursive: true });
    writeFileSync(args.sqlOut, result.sql, 'utf8');
    console.log(
      `[r2:migrate-task1-webp] Generated SQL -> ${args.sqlOut} (task2Cleared=${result.task2Cleared}, task1Migrated=${result.task1Migrated}, task1InventoriesCleared=${result.task1InventoriesCleared})`,
    );
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error(
      `[r2:migrate-task1-webp] Error: ${err instanceof Error ? err.message : String(err)}`,
    );
    process.exit(1);
  });
}
