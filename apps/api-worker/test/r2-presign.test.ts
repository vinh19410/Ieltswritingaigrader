import { env } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import type { WorkerEnv } from '../src/env';
import { createApp } from '../src/index';

const AUTH_HEADERS = {
  Authorization: 'Bearer tok_p1',
  'Content-Type': 'application/json',
};

const R2_CREDS: Partial<WorkerEnv> = {
  R2_ACCOUNT_ID: 'acc123456',
  R2_BUCKET_NAME: 'writebuddy-media-staging',
  R2_ACCESS_KEY_ID: 'test-key-id',
  R2_SECRET_ACCESS_KEY: 'test-secret-key',
};

describe('POST /uploads/presign (aws4fetch R2 SigV4)', () => {
  it('fails closed 503 when R2 credentials are missing and rejects invalid MIME/size', async () => {
    const app = createApp({ verifyClerkToken: async () => ({ sub: 'user_p1' }) });

    const missing = await app.fetch(
      new Request('http://localhost/uploads/presign', {
        method: 'POST',
        headers: AUTH_HEADERS,
        body: JSON.stringify({ filename: 'essay.pdf', contentType: 'application/pdf', sizeBytes: 1024 }),
      }),
      { ...env, R2_ACCOUNT_ID: '' } as WorkerEnv,
    );
    expect(missing.status).toBe(503);

    const tooLarge = await app.fetch(
      new Request('http://localhost/uploads/presign', {
        method: 'POST',
        headers: AUTH_HEADERS,
        body: JSON.stringify({ filename: 'big.pdf', contentType: 'application/pdf', sizeBytes: 11_000_000 }),
      }),
      { ...env, ...R2_CREDS } as WorkerEnv,
    );
    expect(tooLarge.status).toBe(400);

    const badMime = await app.fetch(
      new Request('http://localhost/uploads/presign', {
        method: 'POST',
        headers: AUTH_HEADERS,
        body: JSON.stringify({ filename: 'run.exe', contentType: 'application/octet-stream', sizeBytes: 100 }),
      }),
      { ...env, ...R2_CREDS } as WorkerEnv,
    );
    expect(badMime.status).toBe(400);
  });

  it('signs Content-Type and Content-Length with X-Amz-Expires=300 and safe user prefix', async () => {
    const app = createApp({ verifyClerkToken: async () => ({ sub: 'user_p1' }) });

    const ok = await app.fetch(
      new Request('http://localhost/uploads/presign', {
        method: 'POST',
        headers: AUTH_HEADERS,
        body: JSON.stringify({ filename: 'essay.pdf', contentType: 'application/pdf', sizeBytes: 4096 }),
      }),
      { ...env, ...R2_CREDS } as WorkerEnv,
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
});
