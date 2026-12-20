import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { WorkerEnv } from '../src/env';
import { createApp } from '../src/index';
import { clearAdminTables } from './admin-test-helpers';
import { spySessionModes } from './test-helpers';

const TOKEN = 'super-secret-internal-token-p2c';
const ACTOR = 'gh-actions:crawl-youpass:manual';
const allowLimiter = { limit: async () => ({ success: true }) };

const makeEnv = (overrides: Partial<WorkerEnv> = {}): WorkerEnv =>
  ({ ...env, INTERNAL_SERVICE_TOKEN: TOKEN, ...overrides }) as WorkerEnv;

const makeReq = (path: string, body: unknown, headers: Record<string, string> = {}, method = 'POST') =>
  new Request(`http://localhost/internal${path}`, {
    method,
    headers: { Authorization: `Bearer ${TOKEN}`, 'x-actor': ACTOR, 'Content-Type': 'application/json', ...headers },
    ...(method === 'OPTIONS' ? {} : { body: JSON.stringify(body) }),
  });

const makeItem = (i: number, extra: Record<string, unknown> = {}) => ({
  contentHash: `hash_sec_${i}`,
  task: 'task2',
  type: 'discussion',
  title: `Security Q ${i}`,
  promptText: `Prompt ${i}`,
  ...extra,
});

function b64u(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

async function createSignedCfAccessFixture(aud: string, teamDomain: string) {
  const kp = (await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['sign', 'verify'],
  )) as CryptoKeyPair;
  const pubJwk = (await crypto.subtle.exportKey('jwk', kp.publicKey)) as JsonWebKey;
  const enc = new TextEncoder();
  const h = b64u(enc.encode(JSON.stringify({ alg: 'RS256', kid: 'k1', typ: 'JWT' })));
  const p = b64u(enc.encode(JSON.stringify({ aud: [aud], iss: `https://${teamDomain}`, exp: Math.floor(Date.now() / 1000) + 300 })));
  const sig = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', kp.privateKey, enc.encode(`${h}.${p}`)));
  return { jwt: `${h}.${p}.${b64u(sig)}`, jwks: { keys: [{ ...pubJwk, kid: 'k1', alg: 'RS256' }] } };
}

function assertNoCorsHeaders(res: Response) {
  for (const [k] of res.headers.entries()) {
    expect(k.toLowerCase().startsWith('access-control-')).toBe(false);
  }
}

describe('Internal API security, CORS, CF Access, limits & rate limiter', () => {
  beforeEach(async () => {
    await clearAdminTables(env.DB);
  });

  it('rejects OPTIONS with 405 and emits 0 Access-Control-* headers', async () => {
    const app = createApp({ internalRateLimiter: allowLimiter });
    const optRes = await app.fetch(makeReq('/writing-questions/lookup-hashes', null, { Origin: 'https://evil.example' }, 'OPTIONS'), makeEnv());
    expect(optRes.status).toBe(405);
    assertNoCorsHeaders(optRes);

    const okRes = await app.fetch(makeReq('/writing-questions/lookup-hashes', { contentHashes: [] }, { Origin: 'https://writebuddy.io.vn' }), makeEnv());
    expect(okRes.status).toBe(200);
    assertNoCorsHeaders(okRes);
  });

  it('fails closed 401 when token env missing/empty or Authorization mismatches, and 503 if limiter missing', async () => {
    const app = createApp({ internalRateLimiter: allowLimiter });
    const req = () => makeReq('/writing-questions/lookup-hashes', { contentHashes: [] });
    expect((await app.fetch(req(), makeEnv({ INTERNAL_SERVICE_TOKEN: '' }))).status).toBe(401);
    expect((await app.fetch(req(), makeEnv({ INTERNAL_SERVICE_TOKEN: undefined }))).status).toBe(401);
    expect((await app.fetch(makeReq('/writing-questions/lookup-hashes', { contentHashes: [] }, { Authorization: 'Bearer wrong' }), makeEnv())).status).toBe(401);

    const noLimiterApp = createApp();
    expect((await noLimiterApp.fetch(req(), makeEnv({ INTERNAL_RATE_LIMITER: undefined }))).status).toBe(503);
  });

  it('enforces optional CF Access service tokens and RS256 JWKS JWT verification', async () => {
    const { jwt, jwks } = await createSignedCfAccessFixture('aud-internal-1', 'writebuddy.cloudflareaccess.com');
    const app = createApp({
      internalRateLimiter: allowLimiter,
      fetchFn: async () => new Response(JSON.stringify(jwks), { status: 200, headers: { 'Content-Type': 'application/json' } }),
    });
    const cfEnv = makeEnv({
      CF_ACCESS_CLIENT_ID: 'cf-id-1',
      CF_ACCESS_CLIENT_SECRET: 'cf-sec-1',
      CF_ACCESS_AUD: 'aud-internal-1',
      CF_ACCESS_TEAM_DOMAIN: 'writebuddy.cloudflareaccess.com',
    });
    const cfHeaders = { 'CF-Access-Client-Id': 'cf-id-1', 'CF-Access-Client-Secret': 'cf-sec-1', 'Cf-Access-Jwt-Assertion': jwt };

    expect((await app.fetch(makeReq('/writing-questions/lookup-hashes', { contentHashes: [] }), cfEnv)).status).toBe(403);
    expect((await app.fetch(makeReq('/writing-questions/lookup-hashes', { contentHashes: [] }, cfHeaders), { ...cfEnv, CF_ACCESS_TEAM_DOMAIN: '' })).status).toBe(403);
    expect((await app.fetch(makeReq('/writing-questions/lookup-hashes', { contentHashes: [] }, cfHeaders), cfEnv)).status).toBe(200);
  });

  it('enforces x-actor, <=20 items, no data: URI, <=1 MiB body, first-primary D1, and secret-free audit logs', async () => {
    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => undefined);
    const { modes, env: spiedEnv } = spySessionModes(makeEnv());
    const app = createApp({ internalRateLimiter: allowLimiter });

    expect((await app.fetch(makeReq('/writing-questions/lookup-hashes', { contentHashes: [] }, { 'x-actor': 'bad actor!' }), spiedEnv)).status).toBe(400);
    expect((await app.fetch(makeReq('/writing-questions/batch-upsert', { items: Array.from({ length: 21 }, (_, i) => makeItem(i)) }), spiedEnv)).status).toBe(400);
    expect((await app.fetch(makeReq('/writing-questions/batch-upsert', { items: [makeItem(1, { sourceImageUrl: 'data:image/png;base64,AAAA' })] }), spiedEnv)).status).toBe(400);
    expect((await app.fetch(makeReq('/writing-questions/lookup-hashes', { contentHashes: ['x'.repeat(1_050_000)] }), spiedEnv)).status).toBe(413);

    expect(modes.every((m) => m === 'first-primary')).toBe(true);
    expect(infoSpy.mock.calls.some(([line]) => String(line).includes('internal_api.audit'))).toBe(true);
    expect(infoSpy.mock.calls.every(([line]) => !String(line).includes(TOKEN))).toBe(true);
    infoSpy.mockRestore();
  });

  // MUST stay last: exhausts real env.INTERNAL_RATE_LIMITER 60 rpm quota on workerd.
  it('returns 429 on request #61 against real env.INTERNAL_RATE_LIMITER binding', async () => {
    const app = createApp();
    const testEnv = makeEnv();
    for (let i = 1; i <= 60; i += 1) {
      const res = await app.fetch(makeReq('/writing-questions/lookup-hashes', { contentHashes: [] }), testEnv);
      expect(res.status).toBe(200);
    }
    const req61 = await app.fetch(makeReq('/writing-questions/lookup-hashes', { contentHashes: [] }), testEnv);
    expect(req61.status).toBe(429);
  });
});
