import { AwsClient } from 'aws4fetch';
import { UPLOAD_PRESIGN_MAX_BYTES } from '@writebuddy/contracts';
import type { WorkerEnv } from '../env';

export const DEFAULT_PRESIGN_EXPIRES_SECONDS = 300;
export const DEFAULT_PRESIGN_GET_EXPIRES_SECONDS = 180;

const MIME_TO_EXTENSION: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
};

const SAFE_SEGMENT_RE = /^[A-Za-z0-9._-]{1,128}$/;

export type R2PresignEnv = Pick<
  WorkerEnv,
  'R2_ACCOUNT_ID' | 'R2_BUCKET_NAME' | 'R2_ACCESS_KEY_ID' | 'R2_SECRET_ACCESS_KEY'
>;

export class R2PresignConfigError extends Error {
  constructor(message = 'R2 presign credentials are not configured') {
    super(message);
    this.name = 'R2PresignConfigError';
  }
}

export class R2PresignKeyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'R2PresignKeyError';
  }
}

export interface CreateR2PresignedPutInput {
  objectKey: string;
  contentType: string;
  sizeBytes: number;
  cacheControl?: string;
  maxBytes?: number;
  expiresSeconds?: number;
  now?: Date;
}

export interface R2PresignedPutResult {
  uploadUrl: string;
  objectKey: string;
  expiresAt: string;
}

export interface CreateR2PresignedGetInput {
  objectKey: string;
  expiresInSeconds?: number;
  now?: Date;
}

export interface R2PresignedGetResult {
  url: string;
  objectKey: string;
  expiresAt: string;
}

export function sanitizeUserIdSegment(userId: string): string {
  const trimmed = userId.trim();
  if (
    !trimmed || trimmed.includes('..') || trimmed.includes('/')
    || trimmed.includes('\\') || !SAFE_SEGMENT_RE.test(trimmed)
  ) {
    throw new R2PresignKeyError('Invalid user identifier for upload key');
  }
  return trimmed;
}

export function buildGradingUploadPrefix(userId: string): string {
  return `tmp/grading-uploads/${sanitizeUserIdSegment(userId)}/`;
}

export function validateSafeObjectKey(objectKey: string): string {
  if (
    !objectKey || objectKey.startsWith('/') || objectKey.endsWith('/')
    || objectKey.includes('\\') || objectKey.includes('\0')
  ) {
    throw new R2PresignKeyError('Invalid R2 object key');
  }
  for (const segment of objectKey.split('/')) {
    if (!segment || segment === '.' || segment === '..' || segment.includes('..')) {
      throw new R2PresignKeyError('Path traversal is forbidden in R2 object key');
    }
  }
  return objectKey;
}

export function resolveUploadExtension(contentType: string, filename: string): string {
  const mapped = MIME_TO_EXTENSION[contentType.trim().toLowerCase()];
  if (mapped) return mapped;
  const dotIdx = filename.lastIndexOf('.');
  if (dotIdx !== -1) {
    const ext = filename.slice(dotIdx + 1).toLowerCase();
    if (/^[a-z0-9]{1,10}$/.test(ext)) return ext;
  }
  return 'bin';
}

export function buildGradingUploadKey(
  userId: string,
  contentType: string,
  filename: string,
): string {
  const prefix = buildGradingUploadPrefix(userId);
  const ext = resolveUploadExtension(contentType, filename);
  return validateSafeObjectKey(`${prefix}${crypto.randomUUID()}.${ext}`);
}

function buildPresignContext(
  objectKeyRaw: string,
  expiresSeconds: number,
  now: Date,
  env: R2PresignEnv,
) {
  const accountId = env.R2_ACCOUNT_ID?.trim() ?? '';
  const bucketName = env.R2_BUCKET_NAME?.trim() ?? '';
  const accessKeyId = env.R2_ACCESS_KEY_ID?.trim() ?? '';
  const secretAccessKey = env.R2_SECRET_ACCESS_KEY?.trim() ?? '';
  if (!accountId || !bucketName || !accessKeyId || !secretAccessKey) {
    throw new R2PresignConfigError();
  }

  const objectKey = validateSafeObjectKey(objectKeyRaw);
  const encodedKey = objectKey.split('/').map(encodeURIComponent).join('/');
  const endpoint = new URL(
    `https://${encodeURIComponent(accountId)}.r2.cloudflarestorage.com/${encodeURIComponent(bucketName)}/${encodedKey}`,
  );
  endpoint.searchParams.set('X-Amz-Expires', String(expiresSeconds));
  const datetime = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const aws = new AwsClient({ accessKeyId, secretAccessKey, service: 's3', region: 'auto' });
  const expiresAt = new Date(now.getTime() + expiresSeconds * 1000).toISOString();
  return { objectKey, endpoint, datetime, aws, expiresAt };
}

/** Generates an AWS SigV4 presigned PUT URL against Cloudflare R2 (`aws4fetch`). */
export async function createR2PresignedPutUrl(
  input: CreateR2PresignedPutInput,
  env: R2PresignEnv,
): Promise<R2PresignedPutResult> {
  const maxBytes = input.maxBytes ?? UPLOAD_PRESIGN_MAX_BYTES;
  const expiresSeconds = input.expiresSeconds ?? DEFAULT_PRESIGN_EXPIRES_SECONDS;
  if (!Number.isInteger(input.sizeBytes) || input.sizeBytes < 1 || input.sizeBytes > maxBytes) {
    throw new R2PresignKeyError(`Upload size must be between 1 and ${maxBytes} bytes`);
  }

  const now = input.now ?? new Date();
  const ctx = buildPresignContext(input.objectKey, expiresSeconds, now, env);
  const headers: Record<string, string> = {
    'Content-Type': input.contentType,
    'Content-Length': String(input.sizeBytes),
    ...(input.cacheControl ? { 'Cache-Control': input.cacheControl } : {}),
  };
  const signedRequest = await ctx.aws.sign(ctx.endpoint.toString(), {
    method: 'PUT',
    headers,
    aws: { signQuery: true, allHeaders: true, datetime: ctx.datetime },
  });
  return { uploadUrl: signedRequest.url, objectKey: ctx.objectKey, expiresAt: ctx.expiresAt };
}

/**
 * Generates a short-lived AWS SigV4 presigned GET URL against Cloudflare R2 (default 180s)
 * so OpenAI Vision can fetch uploaded images directly without buffering bytes in Worker RAM.
 */
export async function createR2PresignedGetUrl(
  input: CreateR2PresignedGetInput,
  env: R2PresignEnv,
): Promise<R2PresignedGetResult> {
  const expiresInSeconds = input.expiresInSeconds ?? DEFAULT_PRESIGN_GET_EXPIRES_SECONDS;
  if (!Number.isInteger(expiresInSeconds) || expiresInSeconds < 1 || expiresInSeconds > 3600) {
    throw new R2PresignKeyError('Presigned GET expiry must be between 1 and 3600 seconds');
  }

  const now = input.now ?? new Date();
  const ctx = buildPresignContext(input.objectKey, expiresInSeconds, now, env);
  const signedRequest = await ctx.aws.sign(ctx.endpoint.toString(), {
    method: 'GET',
    aws: { signQuery: true, datetime: ctx.datetime },
  });
  return { url: signedRequest.url, objectKey: ctx.objectKey, expiresAt: ctx.expiresAt };
}
