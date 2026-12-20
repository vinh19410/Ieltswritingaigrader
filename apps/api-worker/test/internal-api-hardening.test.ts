import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createD1Client, writingQuestions, writingQuestionSurfaces } from '@writebuddy/db-d1';
import type { WorkerEnv } from '../src/env';
import { createApp } from '../src/index';
import { clearAdminTables } from './admin-test-helpers';

const TOKEN = 'hardening-token-p2c';
const ACTOR = 'gh-actions:crawl-youpass:hardening';
const TEAM = 'writebuddy.cloudflareaccess.com';
const AUD = 'aud-hardening-1';
const allowLimiter = { limit: async () => ({ success: true }) };
const R2_ENV: Partial<WorkerEnv> = {
  INTERNAL_SERVICE_TOKEN: TOKEN,
  R2_ACCOUNT_ID: 'acct-123',
  R2_BUCKET_NAME: 'writebuddy-media',
  R2_ACCESS_KEY_ID: 'key-id',
  R2_SECRET_ACCESS_KEY: 'key-secret',
  R2_PUBLIC_URL: 'https://r2.writebuddy.io.vn',
};
const makeEnv = (extra: Partial<WorkerEnv> = {}): WorkerEnv => ({ ...env, ...R2_ENV, ...extra }) as WorkerEnv;
const postJson = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request(`http://localhost/internal${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'x-actor': ACTOR, 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });

function b64u(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

async function makeKeyFixture(kid: string) {
  const kp = (await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['sign', 'verify'],
  )) as CryptoKeyPair;
  const jwk = { ...((await crypto.subtle.exportKey('jwk', kp.publicKey)) as JsonWebKey), kid, alg: 'RS256' };
  const sign = async (payload: Record<string, unknown>, hdr: Record<string, unknown> = {}) => {
    const enc = new TextEncoder();
    const h = b64u(enc.encode(JSON.stringify({ alg: 'RS256', kid, typ: 'JWT', ...hdr })));
    const p = b64u(enc.encode(JSON.stringify(payload)));
    const sig = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', kp.privateKey, enc.encode(`${h}.${p}`)));
    return `${h}.${p}.${b64u(sig)}`;
  };
  return { jwk, sign };
}

describe('Internal API Round-1 Hardening', () => {
  beforeEach(async () => {
    await clearAdminTables(env.DB);
  });

  it('rejects percent-encoded traversal and unsafe segments on /internal/uploads/presign', async () => {
    const app = createApp({ internalRateLimiter: allowLimiter });
    const badKeys = [
      'writing-questions/%2e%2e/secret.png',
      'writing-questions/sub%2fa.png',
      'writing-questions/sub%5ca.png',
      'writing-questions/a%20b.png',
      'writing-questions/../a.png',
      'writing-questions/./a.png',
      'writing-questions/a..b.png',
      'writing-questions//a.png',
    ];
    for (const objectKey of badKeys) {
      const res = await app.fetch(postJson('/uploads/presign', { objectKey, contentType: 'image/png', sizeBytes: 128 }), makeEnv());
      expect(res.status, `expected 400 for ${objectKey}`).toBe(400);
    }

    const ok = await app.fetch(
      postJson('/uploads/presign', { objectKey: 'writing-questions/2026/chart_01.png', contentType: 'image/png', sizeBytes: 512 }),
      makeEnv(),
    );
    expect(ok.status).toBe(200);
    const body = (await ok.json()) as { uploadUrl: string; objectKey: string; publicUrl?: string };
    expect(body.objectKey).toBe('writing-questions/2026/chart_01.png');
    expect(body.publicUrl).toBe(`https://r2.writebuddy.io.vn/${body.objectKey}`);
    expect(new URL(body.uploadUrl).pathname).toBe(`/writebuddy-media/${body.objectKey}`);
  });

  it('blocks CF_ACCESS_TEAM_DOMAIN SSRF and fails closed on half-configured CF Access env', async () => {
    const fetchSpy = vi.fn(async () => new Response('should-not-fetch', { status: 200 }));
    const app = createApp({ internalRateLimiter: allowLimiter, fetchFn: fetchSpy });
    const req = (hdrs: Record<string, string> = {}) => postJson('/writing-questions/lookup-hashes', { contentHashes: [] }, hdrs);

    for (const badDomain of ['127.0.0.1', '169.254.169.254', 'evil.com', 'a.b.cloudflareaccess.com']) {
      const res = await app.fetch(
        req({ 'Cf-Access-Jwt-Assertion': 'a.b.c' }),
        makeEnv({ CF_ACCESS_AUD: AUD, CF_ACCESS_TEAM_DOMAIN: badDomain }),
      );
      expect(res.status, `expected 403 for ${badDomain}`).toBe(403);
    }
    expect(fetchSpy).not.toHaveBeenCalled();

    expect((await app.fetch(req(), makeEnv({ CF_ACCESS_TEAM_DOMAIN: TEAM, CF_ACCESS_AUD: '' }))).status).toBe(403);
    expect((await app.fetch(req(), makeEnv({ CF_ACCESS_AUD: AUD, CF_ACCESS_TEAM_DOMAIN: '' }))).status).toBe(403);
    expect((await app.fetch(req(), makeEnv({ CF_ACCESS_CLIENT_ID: 'id-only', CF_ACCESS_CLIENT_SECRET: '' }))).status).toBe(403);
    expect((await app.fetch(req(), makeEnv({ CF_ACCESS_CLIENT_ID: '', CF_ACCESS_CLIENT_SECRET: 'sec-only' }))).status).toBe(403);
  });

  it('enforces JWT claims (exp, nbf, aud, iss, alg, signature) and refetches JWKS once on kid rotation', async () => {
    const k1 = await makeKeyFixture('k1');
    const k2 = await makeKeyFixture('k2');
    let jwksCalls = 0;
    let activeKeys = [k1.jwk];
    const fetchFn = vi.fn(async () => {
      jwksCalls += 1;
      return new Response(JSON.stringify({ keys: activeKeys }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    });
    const app = createApp({ internalRateLimiter: allowLimiter, fetchFn });
    const cfEnv = makeEnv({ CF_ACCESS_AUD: AUD, CF_ACCESS_TEAM_DOMAIN: TEAM });
    const nowSec = Math.floor(Date.now() / 1000);
    const base = { aud: [AUD], iss: `https://${TEAM}`, exp: nowSec + 300, nbf: nowSec - 10 };
    const callWithJwt = (jwt: string) =>
      app.fetch(postJson('/writing-questions/lookup-hashes', { contentHashes: [] }, { 'Cf-Access-Jwt-Assertion': jwt }), cfEnv);

    expect((await callWithJwt(await k1.sign({ ...base, exp: nowSec - 5 }))).status).toBe(403);
    expect((await callWithJwt(await k1.sign({ ...base, nbf: nowSec + 120 }))).status).toBe(403);
    expect((await callWithJwt(await k1.sign({ ...base, nbf: 'not-a-number' }))).status).toBe(403);
    expect((await callWithJwt(await k1.sign({ ...base, aud: ['wrong-aud'] }))).status).toBe(403);
    expect((await callWithJwt(await k1.sign({ ...base, iss: 'https://other.cloudflareaccess.com' }))).status).toBe(403);
    expect((await callWithJwt(await k1.sign(base, { alg: 'HS256' }))).status).toBe(403);

    const validK1 = await k1.sign(base);
    const [h, p, s] = validK1.split('.');
    const tampered = `${h}.${p}.${s.slice(0, -2)}AA`;
    expect((await callWithJwt(tampered)).status).toBe(403);
    expect((await callWithJwt(validK1)).status).toBe(200);
    expect(jwksCalls).toBe(1);
    expect((await callWithJwt(validK1)).status).toBe(200);
    expect(jwksCalls).toBe(1);

    activeKeys = [k1.jwk, k2.jwk];
    const validK2 = await k2.sign(base);
    expect((await callWithJwt(validK2)).status).toBe(200);
    expect(jwksCalls).toBe(2);
  });

  it('rejects chunked request stream > 1 MiB without Content-Length with 413', async () => {
    const app = createApp({ internalRateLimiter: allowLimiter });
    const chunk = new Uint8Array(256 * 1024).fill(97);
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        for (let i = 0; i < 5; i += 1) controller.enqueue(chunk);
        controller.close();
      },
    });
    const req = new Request('http://localhost/internal/writing-questions/lookup-hashes', {
      method: 'POST',
      headers: { Authorization: `Bearer ${TOKEN}`, 'x-actor': ACTOR, 'Content-Type': 'application/json' },
      body: stream,
      // @ts-expect-error duplex is required by Fetch API for streaming Request bodies
      duplex: 'half',
    });
    expect(req.headers.get('content-length')).toBeNull();
    expect((await app.fetch(req, makeEnv())).status).toBe(413);
  });

  it('normalizes expectedGeneratedAt on surfaces CAS and deletes all versions when version omitted', async () => {
    const app = createApp({ internalRateLimiter: allowLimiter });
    const db = createD1Client(env.DB, 'first-primary');
    await db.insert(writingQuestions).values({
      id: 'q_cas', contentHash: 'h_cas', task: 'task2', type: 'discussion', status: 'draft',
      title: 'CAS Q', promptText: 'Prompt', tagsJson: '[]',
      createdAt: '2026-12-20T00:00:00.000Z', updatedAt: '2026-12-20T00:00:00.000Z',
    });

    expect((await app.fetch(postJson('/writing-questions/q_cas/surfaces', {
      action: 'upsert', surfaceType: 'writing_guide', version: 'v1', sourceHash: 's1',
      generatedAt: '2026-12-20T01:00:00Z', payload: { a: 1 },
    }), makeEnv())).status).toBe(200);

    expect((await app.fetch(postJson('/writing-questions/q_cas/surfaces', {
      action: 'upsert', surfaceType: 'writing_guide', version: 'v1', sourceHash: 's2',
      generatedAt: '2026-12-20T02:00:00Z', expectedGeneratedAt: 'not-a-timestamp', payload: { a: 2 },
    }), makeEnv())).status).toBe(400);

    expect((await app.fetch(postJson('/writing-questions/q_cas/surfaces', {
      action: 'upsert', surfaceType: 'writing_guide', version: 'v1', sourceHash: 's2',
      generatedAt: '2026-12-20T02:00:00Z', expectedGeneratedAt: '2026-12-20T01:00:00Z', payload: { a: 2 },
    }), makeEnv())).status).toBe(200);

    expect((await app.fetch(postJson('/writing-questions/q_cas/surfaces', {
      action: 'delete', surfaceType: 'writing_guide', expectedGeneratedAt: 'bad-ts',
    }), makeEnv())).status).toBe(400);

    const del = await app.fetch(postJson('/writing-questions/q_cas/surfaces', {
      action: 'delete', surfaceType: 'writing_guide', expectedGeneratedAt: '2026-12-20T02:00:00Z',
    }), makeEnv());
    expect(del.status).toBe(200);
    expect(await del.json()).toEqual({ deleted: 1, action: 'delete' });
    expect(await db.select().from(writingQuestionSurfaces)).toHaveLength(0);
  });
});
