import { env } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import type { WorkerEnv } from '../src/env';
import {
  createR2PresignedGetUrl,
  R2PresignConfigError,
  R2PresignKeyError,
  sanitizeUserIdSegment,
  validateSafeObjectKey,
} from '../src/extraction/r2-presigner';
import { createApp } from '../src/index';

const AUTH_HEADERS = {
  Authorization: 'Bearer tok_p1',
  'Content-Type': 'application/json',
};

// Local mode bypasses R2, and a developer's `.dev.vars` may turn it on.
const testEnv = { ...env, LOCAL_DEV_MODE: 'false' } as WorkerEnv;

const R2_CREDS: Partial<WorkerEnv> = {
  R2_ACCOUNT_ID: 'acc123456',
  R2_BUCKET_NAME: 'writebuddy-media-staging',
  R2_ACCESS_KEY_ID: 'test-key-id',
  R2_SECRET_ACCESS_KEY: 'test-secret-key',
};

describe('POST /uploads/presign & R2 SigV4 helpers (aws4fetch)', () => {
  it('fails closed 503 when R2 credentials are missing and rejects invalid MIME/size', async () => {
    const app = createApp({ verifyAuthToken: async () => ({ sub: 'user_p1' }) });

    const missing = await app.fetch(
      new Request('http://localhost/uploads/presign', {
        method: 'POST',
        headers: AUTH_HEADERS,
        body: JSON.stringify({ filename: 'essay.pdf', contentType: 'application/pdf', sizeBytes: 1024 }),
      }),
      { ...testEnv, R2_ACCOUNT_ID: '' },
    );
    expect(missing.status).toBe(503);

    const tooLarge = await app.fetch(
      new Request('http://localhost/uploads/presign', {
        method: 'POST',
        headers: AUTH_HEADERS,
        body: JSON.stringify({ filename: 'big.pdf', contentType: 'application/pdf', sizeBytes: 11_000_000 }),
      }),
      { ...testEnv, ...R2_CREDS },
    );
    expect(tooLarge.status).toBe(400);

    const badMime = await app.fetch(
      new Request('http://localhost/uploads/presign', {
        method: 'POST',
        headers: AUTH_HEADERS,
        body: JSON.stringify({ filename: 'run.exe', contentType: 'application/octet-stream', sizeBytes: 100 }),
      }),
      { ...testEnv, ...R2_CREDS },
    );
    expect(badMime.status).toBe(400);
  });

  it('signs PUT with Content-Type, Content-Length, X-Amz-Expires=300 and safe user prefix', async () => {
    const app = createApp({ verifyAuthToken: async () => ({ sub: 'user_p1' }) });

    const ok = await app.fetch(
      new Request('http://localhost/uploads/presign', {
        method: 'POST',
        headers: AUTH_HEADERS,
        body: JSON.stringify({ filename: 'essay.pdf', contentType: 'application/pdf', sizeBytes: 4096 }),
      }),
      { ...testEnv, ...R2_CREDS },
    );
    expect(ok.status).toBe(200);

    const body = (await ok.json()) as { uploadUrl: string; objectKey: string; expiresAt: string };
    expect(body.objectKey.startsWith('tmp/grading-uploads/user_p1/')).toBe(true);
    expect(body.objectKey.endsWith('.pdf')).toBe(true);

    const parsedUrl = new URL(body.uploadUrl);
    expect(parsedUrl.searchParams.get('X-Amz-Expires')).toBe('300');
    const signedHeaders = parsedUrl.searchParams.get('X-Amz-SignedHeaders') ?? '';
    expect(signedHeaders).toContain('content-type');
    expect(signedHeaders).toContain('content-length');
    expect(signedHeaders).toContain('host');
  });

  it('signs GET with X-Amz-Expires=180 and fails closed when creds or keys are invalid', async () => {
    const signed = await createR2PresignedGetUrl(
      { objectKey: 'tmp/grading-uploads/user_p1/photo.png' },
      R2_CREDS as WorkerEnv,
    );
    expect(signed.objectKey).toBe('tmp/grading-uploads/user_p1/photo.png');
    const parsed = new URL(signed.url);
    expect(parsed.hostname).toBe('acc123456.r2.cloudflarestorage.com');
    expect(parsed.pathname).toBe('/writebuddy-media-staging/tmp/grading-uploads/user_p1/photo.png');
    expect(parsed.searchParams.get('X-Amz-Expires')).toBe('180');
    expect(parsed.searchParams.get('X-Amz-Algorithm')).toBe('AWS4-HMAC-SHA256');
    expect(parsed.searchParams.get('X-Amz-Signature')).toMatch(/^[a-f0-9]{64}$/u);

    await expect(
      createR2PresignedGetUrl({ objectKey: 'tmp/grading-uploads/user_p1/photo.png' }, {} as WorkerEnv),
    ).rejects.toBeInstanceOf(R2PresignConfigError);

    await expect(
      createR2PresignedGetUrl({ objectKey: '../escape.png' }, R2_CREDS as WorkerEnv),
    ).rejects.toBeInstanceOf(R2PresignKeyError);
  });

  it('validates safe object keys and sanitizes userId segments against traversal', () => {
    expect(validateSafeObjectKey('tmp/grading-uploads/user_1/file.png')).toBe(
      'tmp/grading-uploads/user_1/file.png',
    );
    expect(() => validateSafeObjectKey('/leading/slash.png')).toThrow(R2PresignKeyError);
    expect(() => validateSafeObjectKey('tmp/../secret.png')).toThrow(R2PresignKeyError);
    expect(() => validateSafeObjectKey('tmp/a..b/file.png')).toThrow(R2PresignKeyError);
    expect(() => validateSafeObjectKey('tmp/dir/')).toThrow(R2PresignKeyError);
    expect(() => validateSafeObjectKey('tmp\\win\\file.png')).toThrow(R2PresignKeyError);

    expect(sanitizeUserIdSegment('user_2abc-XYZ.1')).toBe('user_2abc-XYZ.1');
    expect(() => sanitizeUserIdSegment('')).toThrow(R2PresignKeyError);
    expect(() => sanitizeUserIdSegment('../admin')).toThrow(R2PresignKeyError);
    expect(() => sanitizeUserIdSegment('user/sub')).toThrow(R2PresignKeyError);
    expect(() => sanitizeUserIdSegment('user with space')).toThrow(R2PresignKeyError);
  });
});
