import { AwsClient } from 'aws4fetch';
import { UPLOAD_PRESIGN_MAX_BYTES } from '@writebuddy/contracts';
import type { WorkerEnv } from '../env';

export const DEFAULT_PRESIGN_EXPIRES_SECONDS = 300;

const MIME_TO_EXTENSION: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
};

const SAFE_SEGMENT_RE = /^[A-Za-z0-9._-]{1,128}$/;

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
  maxBytes?: number;
  expiresSeconds?: number;
  now?: Date;
}

export interface R2PresignedPutResult {
  uploadUrl: string;
  objectKey: string;
  expiresAt: string;
}

export function sanitizeUserIdSegment(userId: string): string {
  const trimmed = userId.trim();
  if (
    !trimmed
    || trimmed.includes('..')
    || trimmed.includes('/')
    || trimmed.includes('\\')
    || !SAFE_SEGMENT_RE.test(trimmed)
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
    !objectKey
    || objectKey.startsWith('/')
    || objectKey.endsWith('/')
    || objectKey.includes('\\')
    || objectKey.includes('\0')
  ) {
    throw new R2PresignKeyError('Invalid R2 object key');
  }

  const segments = objectKey.split('/');
  for (const segment of segments) {
    if (!segment || segment === '.' || segment === '..' || segment.includes('..')) {
      throw new R2PresignKeyError('Path traversal is forbidden in R2 object key');
    }
  }
  return objectKey;
}

export function resolveUploadExtension(contentType: string, filename: string): string {
  const normalizedMime = contentType.trim().toLowerCase();
  const mapped = MIME_TO_EXTENSION[normalizedMime];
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

function resolveR2PresignCredentials(env: WorkerEnv): {
  accountId: string;
  bucketName: string;
  accessKeyId: string;
  secretAccessKey: string;
} {
  const accountId = env.R2_ACCOUNT_ID?.trim() ?? '';
  const bucketName = env.R2_BUCKET_NAME?.trim() ?? '';
  const accessKeyId = env.R2_ACCESS_KEY_ID?.trim() ?? '';
  const secretAccessKey = env.R2_SECRET_ACCESS_KEY?.trim() ?? '';

  if (!accountId || !bucketName || !accessKeyId || !secretAccessKey) {
    throw new R2PresignConfigError();
  }
  return { accountId, bucketName, accessKeyId, secretAccessKey };
}

/**
 * Generates an AWS SigV4 presigned PUT URL against Cloudflare R2 using `aws4fetch`
 * (~5 KB, zero `@aws-sdk/client-s3`). Locks `Content-Type` and `Content-Length` in
 * `X-Amz-SignedHeaders` via `allHeaders: true` and `signQuery: true`.
 */
export async function createR2PresignedPutUrl(
  input: CreateR2PresignedPutInput,
  env: WorkerEnv,
): Promise<R2PresignedPutResult> {
  const { accountId, bucketName, accessKeyId, secretAccessKey } = resolveR2PresignCredentials(env);
  const objectKey = validateSafeObjectKey(input.objectKey);
  const maxBytes = input.maxBytes ?? UPLOAD_PRESIGN_MAX_BYTES;
  const expiresSeconds = input.expiresSeconds ?? DEFAULT_PRESIGN_EXPIRES_SECONDS;

  if (!Number.isInteger(input.sizeBytes) || input.sizeBytes < 1 || input.sizeBytes > maxBytes) {
    throw new R2PresignKeyError(`Upload size must be between 1 and ${maxBytes} bytes`);
  }

  const encodedKey = objectKey.split('/').map(encodeURIComponent).join('/');
  const endpoint = new URL(
    `https://${encodeURIComponent(accountId)}.r2.cloudflarestorage.com/${encodeURIComponent(bucketName)}/${encodedKey}`,
  );
  endpoint.searchParams.set('X-Amz-Expires', String(expiresSeconds));

  const now = input.now ?? new Date();
  const datetime = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const aws = new AwsClient({
    accessKeyId,
    secretAccessKey,
    service: 's3',
    region: 'auto',
  });

  const signedRequest = await aws.sign(endpoint.toString(), {
    method: 'PUT',
    headers: {
      'Content-Type': input.contentType,
      'Content-Length': String(input.sizeBytes),
    },
    aws: {
      signQuery: true,
      allHeaders: true,
      datetime,
    },
  });

  return {
    uploadUrl: signedRequest.url,
    objectKey,
    expiresAt: new Date(now.getTime() + expiresSeconds * 1000).toISOString(),
  };
}
