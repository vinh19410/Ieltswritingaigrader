import { readFileSync } from 'node:fs';
import {
  GetBucketLifecycleConfigurationCommand,
  ListMultipartUploadsCommand,
  ListObjectsV2Command,
  S3Client,
  type LifecycleRule,
} from '@aws-sdk/client-s3';
import { MongoClient } from 'mongodb';

export const DEFAULT_R2_BUCKET = 'write-buddy';

export interface R2ConnectionConfig {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
}

export interface R2ObjectEntry {
  key: string;
  size: number;
  lastModified?: Date;
  etag?: string;
  storageClass?: string;
}

export interface R2MultipartUploadEntry {
  key: string;
  uploadId: string;
  initiated?: Date;
}

export interface R2LifecycleRuleSummary {
  id?: string;
  status?: string;
  prefix: string;
  expirationDays?: number;
  abortIncompleteMultipartUploadDays?: number;
  raw: LifecycleRule;
}

export type R2CapabilityResult<T> =
  | { supported: true; items: T[] }
  | { supported: false; reason: string };

export interface MinimalR2S3Client {
  send(command: unknown): Promise<unknown>;
}

export interface ParsedCliFlags {
  flags: Record<string, string | boolean>;
  positional: string[];
}

export function resolveR2Config(
  env: Record<string, string | undefined>,
  bucketOverride?: string,
): R2ConnectionConfig {
  const accountId = (env.CLOUDFLARE_ACCOUNT_ID ?? env.R2_ACCOUNT_ID ?? '').trim();
  const accessKeyId = (env.R2_ACCESS_KEY_ID ?? '').trim();
  const secretAccessKey = (env.R2_SECRET_ACCESS_KEY ?? '').trim();
  const bucket = (bucketOverride ?? env.R2_BUCKET_NAME ?? DEFAULT_R2_BUCKET).trim() || DEFAULT_R2_BUCKET;

  const missing: string[] = [];
  if (!accountId) missing.push('CLOUDFLARE_ACCOUNT_ID (or R2_ACCOUNT_ID)');
  if (!accessKeyId) missing.push('R2_ACCESS_KEY_ID');
  if (!secretAccessKey) missing.push('R2_SECRET_ACCESS_KEY');

  if (missing.length > 0) {
    throw new Error(`Missing required R2 environment variables: ${missing.join(', ')}`);
  }

  return { accountId, accessKeyId, secretAccessKey, bucket };
}

export function createR2S3Client(config: R2ConnectionConfig): S3Client {
  return new S3Client({
    region: 'auto',
    endpoint: `https://${config.accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
  });
}

function stripEtagQuotes(etag: string | undefined): string | undefined {
  if (!etag) return undefined;
  return etag.replace(/^"+|"+$/g, '');
}

function extractErrorMeta(err: unknown): { name: string; code: string; status?: number; message: string } {
  const e = (err ?? {}) as {
    name?: string;
    Code?: string;
    code?: string;
    message?: string;
    $metadata?: { httpStatusCode?: number };
  };
  return {
    name: String(e.name ?? ''),
    code: String(e.Code ?? e.code ?? ''),
    status: e.$metadata?.httpStatusCode,
    message: String(e.message ?? err),
  };
}

export async function listAllR2Objects(
  client: MinimalR2S3Client,
  bucket: string,
  prefix?: string,
): Promise<R2ObjectEntry[]> {
  const objects: R2ObjectEntry[] = [];
  let continuationToken: string | undefined;

  do {
    const res = (await client.send(
      new ListObjectsV2Command({
        Bucket: bucket,
        ...(prefix ? { Prefix: prefix } : {}),
        ContinuationToken: continuationToken,
      }),
    )) as {
      Contents?: Array<{
        Key?: string;
        Size?: number;
        LastModified?: Date;
        ETag?: string;
        StorageClass?: string;
      }>;
      IsTruncated?: boolean;
      NextContinuationToken?: string;
    };

    for (const item of res.Contents ?? []) {
      if (!item.Key) continue;
      objects.push({
        key: item.Key,
        size: Number(item.Size ?? 0),
        lastModified: item.LastModified,
        etag: stripEtagQuotes(item.ETag),
        storageClass: item.StorageClass,
      });
    }

    continuationToken = res.IsTruncated ? res.NextContinuationToken : undefined;
  } while (continuationToken);

  return objects;
}

export async function listIncompleteMultipartUploads(
  client: MinimalR2S3Client,
  bucket: string,
  prefix?: string,
): Promise<R2CapabilityResult<R2MultipartUploadEntry>> {
  const items: R2MultipartUploadEntry[] = [];
  let keyMarker: string | undefined;
  let uploadIdMarker: string | undefined;

  try {
    do {
      const res = (await client.send(
        new ListMultipartUploadsCommand({
          Bucket: bucket,
          ...(prefix ? { Prefix: prefix } : {}),
          ...(keyMarker ? { KeyMarker: keyMarker } : {}),
          ...(uploadIdMarker ? { UploadIdMarker: uploadIdMarker } : {}),
        }),
      )) as {
        Uploads?: Array<{ Key?: string; UploadId?: string; Initiated?: Date }>;
        IsTruncated?: boolean;
        NextKeyMarker?: string;
        NextUploadIdMarker?: string;
      };

      for (const u of res.Uploads ?? []) {
        if (!u.Key || !u.UploadId) continue;
        items.push({ key: u.Key, uploadId: u.UploadId, initiated: u.Initiated });
      }

      if (res.IsTruncated) {
        keyMarker = res.NextKeyMarker;
        uploadIdMarker = res.NextUploadIdMarker;
      } else {
        keyMarker = undefined;
        uploadIdMarker = undefined;
      }
    } while (keyMarker || uploadIdMarker);

    return { supported: true, items };
  } catch (err) {
    const meta = extractErrorMeta(err);
    if (
      meta.status === 403 ||
      meta.status === 501 ||
      meta.name === 'AccessDenied' ||
      meta.code === 'AccessDenied' ||
      meta.code === 'NotImplemented'
    ) {
      return { supported: false, reason: `${meta.code || meta.name || meta.status}: ${meta.message}` };
    }
    throw err;
  }
}

export async function getBucketLifecycleRules(
  client: MinimalR2S3Client,
  bucket: string,
): Promise<R2CapabilityResult<R2LifecycleRuleSummary>> {
  try {
    const res = (await client.send(
      new GetBucketLifecycleConfigurationCommand({ Bucket: bucket }),
    )) as { Rules?: LifecycleRule[] };

    const items: R2LifecycleRuleSummary[] = (res.Rules ?? []).map((rule) => ({
      id: rule.ID,
      status: rule.Status,
      prefix: rule.Filter?.Prefix ?? rule.Filter?.And?.Prefix ?? rule.Prefix ?? '',
      expirationDays: rule.Expiration?.Days,
      abortIncompleteMultipartUploadDays: rule.AbortIncompleteMultipartUpload?.DaysAfterInitiation,
      raw: rule,
    }));

    return { supported: true, items };
  } catch (err) {
    const meta = extractErrorMeta(err);
    if (
      meta.status === 404 ||
      meta.name === 'NoSuchLifecycleConfiguration' ||
      meta.code === 'NoSuchLifecycleConfiguration'
    ) {
      return { supported: true, items: [] };
    }
    if (meta.status === 403 || meta.name === 'AccessDenied' || meta.code === 'AccessDenied') {
      return { supported: false, reason: `${meta.code || meta.name || meta.status}: ${meta.message}` };
    }
    throw err;
  }
}

export function normalizeReferencedKey(rawEntry: string): string | null {
  const trimmed = rawEntry.trim();
  if (!trimmed) return null;

  let candidate = trimmed;
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      candidate = parsed.pathname;
    } catch {
      return null;
    }
  }

  candidate = candidate.replace(/^\/+/, '');
  if (!candidate) return null;

  try {
    return decodeURIComponent(candidate);
  } catch {
    return candidate;
  }
}

const REFERENCE_JSON_FIELDS = [
  'source_image_url',
  'image_url',
  'imageUrl',
  'sourceImageUrl',
  'image',
  'avatar_url',
  'avatarUrl',
  'raw_payload_r2_key',
  'rawPayloadR2Key',
  'key',
] as const;

function collectKeysFromJson(value: unknown, out: Set<string>): void {
  if (typeof value === 'string') {
    const key = normalizeReferencedKey(value);
    if (key) out.add(key);
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectKeysFromJson(item, out);
    return;
  }
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    if (Array.isArray(record.results)) {
      collectKeysFromJson(record.results, out);
      return;
    }
    for (const field of REFERENCE_JSON_FIELDS) {
      if (typeof record[field] === 'string') {
        const key = normalizeReferencedKey(record[field] as string);
        if (key) out.add(key);
      }
    }
  }
}

export function loadReferencedKeysFromFile(filePath: string): Set<string> {
  const raw = readFileSync(filePath, 'utf8').trim();
  const keys = new Set<string>();
  if (!raw) return keys;

  if (raw.startsWith('[') || raw.startsWith('{')) {
    try {
      collectKeysFromJson(JSON.parse(raw), keys);
      return keys;
    } catch {
      // Fall through to line-by-line parsing.
    }
  }

  for (const line of raw.split(/\r?\n/)) {
    const clean = line.trim();
    if (!clean || clean.startsWith('#')) continue;
    const key = normalizeReferencedKey(clean);
    if (key) keys.add(key);
  }
  return keys;
}

export async function loadMongoReferencedKeys(
  env: Record<string, string | undefined>,
): Promise<Set<string>> {
  const uri = env.MONGODB_URI?.trim();
  const dbName = env.MONGODB_DB_NAME?.trim();
  if (!uri || !dbName) {
    throw new Error('Missing MONGODB_URI or MONGODB_DB_NAME for --check-mongo');
  }

  const client = new MongoClient(uri);
  await client.connect();
  try {
    const docs = await client
      .db(dbName)
      .collection('writing_questions')
      .find({}, { projection: { imageUrl: 1, sourceImageUrl: 1 } })
      .toArray();
    const keys = new Set<string>();
    for (const doc of docs) {
      for (const field of [doc.imageUrl, doc.sourceImageUrl]) {
        if (typeof field === 'string') {
          const key = normalizeReferencedKey(field);
          if (key) keys.add(key);
        }
      }
    }
    return keys;
  } finally {
    await client.close();
  }
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB'];
  let idx = 0;
  let value = bytes;
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024;
    idx += 1;
  }
  return idx === 0 ? `${Math.round(value)} B` : `${value.toFixed(2)} ${units[idx]}`;
}

export function parseCliFlags(argv: readonly string[]): ParsedCliFlags {
  const flags: Record<string, string | boolean> = {};
  const positional: string[] = [];

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--') continue;
    if (!token.startsWith('--')) {
      positional.push(token);
      continue;
    }

    const eqIdx = token.indexOf('=');
    if (eqIdx !== -1) {
      const name = token.slice(2, eqIdx);
      flags[name] = token.slice(eqIdx + 1);
      continue;
    }

    const name = token.slice(2);
    const next = argv[i + 1];
    if (next !== undefined && !next.startsWith('--')) {
      flags[name] = next;
      i += 1;
    } else {
      flags[name] = true;
    }
  }

  return { flags, positional };
}

export async function runWithConcurrency<T>(
  items: readonly T[],
  concurrency: number,
  workerFn: (item: T, index: number) => Promise<void>,
): Promise<void> {
  const limit = Math.max(1, Math.floor(concurrency));
  let cursor = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      await workerFn(items[index], index);
    }
  });
  await Promise.all(workers);
}
