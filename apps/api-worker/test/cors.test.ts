import { env, runDurableObjectAlarm } from 'cloudflare:test';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { beforeEach, describe, expect, it } from 'vitest';
import { createD1Client, orders } from '@writebuddy/db-d1';
import type { WorkerEnv } from '../src/env';
import { createApp } from '../src/index';
import { corsMiddleware } from '../src/middleware/cors';
import { errorHandler } from '../src/middleware/error-handler';
import type { AppEnv } from '../src/types';
import { clearPaymentTables } from './payment-test-helpers';
import { authHeaders, makeUserTestDeps } from './user-test-helpers';

const NOW_ISO = '2026-12-20T08:30:00.000Z';
const INTERNAL_TOKEN = 'cors-test-internal-token';

function assertNoCorsHeaders(res: Response) {
  for (const [k] of res.headers.entries()) {
    expect(k.toLowerCase().startsWith('access-control-')).toBe(false);
  }
}

async function readFullSseStream(res: Response): Promise<string> {
  const reader = res.body!.getReader();
  const decoder = new TextDecoder();
  let output = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      output += decoder.decode(value, { stream: true });
    }
    output += decoder.decode();
  } finally {
    reader.releaseLock();
  }
  return output;
}

describe('CORS middleware (P0-1)', () => {
  beforeEach(async () => {
    await clearPaymentTables(env.DB);
  });

  it('handles OPTIONS preflight for allowed loopback origins and rejects unknown origins', async () => {
    const app = createApp();
    const ok = await app.fetch(
      new Request('http://localhost:9201/health', {
        method: 'OPTIONS',
        headers: {
          Origin: 'http://localhost:9200',
          'Access-Control-Request-Method': 'POST',
          'Access-Control-Request-Headers': 'Authorization, Content-Type',
        },
      }),
      env as WorkerEnv,
    );
    expect(ok.status).toBe(204);
    expect(ok.headers.get('Access-Control-Allow-Origin')).toBe('http://localhost:9200');
    expect(ok.headers.get('Access-Control-Allow-Credentials')).toBe('true');
    expect(ok.headers.get('Access-Control-Allow-Methods')).toBe(
      'GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS',
    );
    expect(ok.headers.get('Access-Control-Allow-Headers')).toContain('Idempotency-Key');
    expect(ok.headers.get('Access-Control-Allow-Headers')).toContain('ngrok-skip-browser-warning');
    expect(ok.headers.get('Access-Control-Max-Age')).toBe('600');
    expect(ok.headers.get('Vary')).toBe(
      'Origin, Access-Control-Request-Method, Access-Control-Request-Headers',
    );

    const evil = await app.fetch(
      new Request('http://localhost:9201/health', {
        method: 'OPTIONS',
        headers: { Origin: 'https://evil.example' },
      }),
      env as WorkerEnv,
    );
    expect(evil.status).toBe(204);
    expect(evil.headers.get('Vary')).toBe(
      'Origin, Access-Control-Request-Method, Access-Control-Request-Headers',
    );
    assertNoCorsHeaders(evil);
  });

  it('filters wildcard * from CORS_ORIGIN, respects WEB_APP_ORIGIN, and fails closed on non-loopback', async () => {
    const app = createApp();

    const wildcardOnly = await app.fetch(
      new Request('http://localhost:9201/health', {
        method: 'OPTIONS',
        headers: { Origin: 'http://localhost:9200' },
      }),
      { ...env, CORS_ORIGIN: '*' } as WorkerEnv,
    );
    expect(wildcardOnly.status).toBe(204);
    assertNoCorsHeaders(wildcardOnly);

    const mixedWildcard = await app.fetch(
      new Request('https://api.writebuddy.io.vn/health', {
        method: 'OPTIONS',
        headers: { Origin: 'https://writebuddy.io.vn' },
      }),
      { ...env, CORS_ORIGIN: '*, https://writebuddy.io.vn/' } as WorkerEnv,
    );
    expect(mixedWildcard.status).toBe(204);
    expect(mixedWildcard.headers.get('Access-Control-Allow-Origin')).toBe(
      'https://writebuddy.io.vn',
    );

    const webAppFallback = await app.fetch(
      new Request('https://api.writebuddy.io.vn/health', {
        method: 'GET',
        headers: { Origin: 'https://app.writebuddy.io.vn' },
      }),
      { ...env, CORS_ORIGIN: undefined, WEB_APP_ORIGIN: 'https://app.writebuddy.io.vn/dashboard' } as WorkerEnv,
    );
    expect(webAppFallback.status).toBe(200);
    expect(webAppFallback.headers.get('Access-Control-Allow-Origin')).toBe(
      'https://app.writebuddy.io.vn',
    );

    const nonLoopbackFailClosed = await app.fetch(
      new Request('https://api.writebuddy.io.vn/health', {
        method: 'GET',
        headers: { Origin: 'http://localhost:9200' },
      }),
      { ...env, CORS_ORIGIN: undefined, WEB_APP_ORIGIN: undefined } as WorkerEnv,
    );
    expect(nonLoopbackFailClosed.status).toBe(200);
    assertNoCorsHeaders(nonLoopbackFailClosed);
  });

  it('attaches CORS + Expose-Headers + Vary: Origin on 200, 401, 404, 429, and 500 responses', async () => {
    const app = createApp();
    const expectedExpose =
      'X-RateLimit-Remaining, X-RateLimit-Reset, X-RateLimit-Limit, X-WriteBuddy-Maintenance, Retry-After, set-auth-token';

    const okRes = await app.fetch(
      new Request('http://localhost:9201/health', {
        headers: { Origin: 'http://localhost:9200' },
      }),
      env as WorkerEnv,
    );
    expect(okRes.status).toBe(200);
    expect(okRes.headers.get('Access-Control-Allow-Origin')).toBe('http://localhost:9200');
    expect(okRes.headers.get('Access-Control-Allow-Credentials')).toBe('true');
    expect(okRes.headers.get('Access-Control-Expose-Headers')).toBe(expectedExpose);
    expect(okRes.headers.get('Vary')).toContain('Origin');

    const unauthRes = await app.fetch(
      new Request('http://localhost:9201/quota', {
        headers: { Origin: 'http://localhost:9200' },
      }),
      env as WorkerEnv,
    );
    expect(unauthRes.status).toBe(401);
    expect(unauthRes.headers.get('Access-Control-Allow-Origin')).toBe('http://localhost:9200');
    expect(unauthRes.headers.get('Access-Control-Expose-Headers')).toBe(expectedExpose);

    const notFoundRes = await app.fetch(
      new Request('http://localhost:9201/definitely-not-a-route', {
        headers: { Origin: 'http://localhost:9200' },
      }),
      env as WorkerEnv,
    );
    expect(notFoundRes.status).toBe(404);
    expect(notFoundRes.headers.get('content-type')).toContain('application/json');
    expect(await notFoundRes.json()).toEqual({
      statusCode: 404,
      message: 'Cannot GET /definitely-not-a-route',
      error: 'Not Found',
    });
    expect(notFoundRes.headers.get('Access-Control-Allow-Origin')).toBe('http://localhost:9200');
    expect(notFoundRes.headers.get('Access-Control-Allow-Credentials')).toBe('true');
    expect(notFoundRes.headers.get('Access-Control-Expose-Headers')).toBe(expectedExpose);
    expect(notFoundRes.headers.get('Vary')).toContain('Origin');

    const evilNotFoundRes = await app.fetch(
      new Request('http://localhost:9201/definitely-not-a-route', {
        headers: { Origin: 'https://evil.example' },
      }),
      env as WorkerEnv,
    );
    expect(evilNotFoundRes.status).toBe(404);
    expect(evilNotFoundRes.headers.get('content-type')).toContain('application/json');
    expect(await evilNotFoundRes.json()).toEqual({
      statusCode: 404,
      message: 'Cannot GET /definitely-not-a-route',
      error: 'Not Found',
    });
    expect(evilNotFoundRes.headers.get('Vary')).toContain('Origin');
    assertNoCorsHeaders(evilNotFoundRes);

    const statusApp = new Hono<AppEnv>();
    statusApp.use('*', corsMiddleware);
    statusApp.get('/rate-limited', (c) => {
      c.header('Retry-After', '60');
      throw new HTTPException(429, { message: 'Too Many Requests' });
    });
    statusApp.get('/boom', () => {
      throw new Error('unexpected internal failure');
    });
    statusApp.onError(errorHandler);

    const rateLimitedRes = await statusApp.fetch(
      new Request('http://localhost:9201/rate-limited', {
        headers: { Origin: 'http://localhost:9200' },
      }),
      env as WorkerEnv,
    );
    expect(rateLimitedRes.status).toBe(429);
    expect(rateLimitedRes.headers.get('Access-Control-Allow-Origin')).toBe('http://localhost:9200');
    expect(rateLimitedRes.headers.get('Access-Control-Allow-Credentials')).toBe('true');
    expect(rateLimitedRes.headers.get('Access-Control-Expose-Headers')).toBe(expectedExpose);
    expect(rateLimitedRes.headers.get('Vary')).toContain('Origin');

    const err500Res = await statusApp.fetch(
      new Request('http://localhost:9201/boom', {
        headers: { Origin: 'http://localhost:9200' },
      }),
      env as WorkerEnv,
    );
    expect(err500Res.status).toBe(500);
    expect(err500Res.headers.get('Access-Control-Allow-Origin')).toBe('http://localhost:9200');
    expect(err500Res.headers.get('Access-Control-Allow-Credentials')).toBe('true');
    expect(err500Res.headers.get('Access-Control-Expose-Headers')).toBe(expectedExpose);
    expect(err500Res.headers.get('Vary')).toContain('Origin');
  });

  it('clones immutable headers safely on GET /payment/orders/:id/stream (PAYMENT_SESSION_DO) and preserves SSE', async () => {
    const db = createD1Client(env.DB, 'first-primary');
    const orderId = 'ord_cors_sse_1';
    await db.insert(orders).values({
      id: orderId,
      orderCode: 'WBCORSSSE1',
      userId: 'user_1',
      tier: 'premium',
      period: 'monthly',
      amount: 59000,
      status: 'pending',
      expiresAt: '2026-12-20T08:45:00.000Z',
      completedAt: null,
      createdAt: NOW_ISO,
    });

    const app = createApp(makeUserTestDeps({ now: () => new Date(NOW_ISO) }));
    const res = await app.fetch(
      new Request(`http://localhost:9201/payment/orders/${orderId}/stream`, {
        headers: { ...authHeaders(), Origin: 'http://localhost:9200' },
      }),
      env as WorkerEnv,
    );
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/event-stream');
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('http://localhost:9200');
    expect(res.headers.get('Access-Control-Allow-Credentials')).toBe('true');
    expect(res.headers.get('Vary')).toContain('Origin');

    const stub = env.PAYMENT_SESSION_DO!.get(env.PAYMENT_SESSION_DO!.idFromName(orderId));
    const readPromise = readFullSseStream(res);
    await stub.markPaid();
    const body = await readPromise;
    expect(body).toContain('data: {"event":"payment_confirmed"}\n\n');
    await runDurableObjectAlarm(stub);
  });

  it('emits 0 Access-Control-* headers on /internal/* (OPTIONS 405 and POST 200)', async () => {
    const app = createApp({ internalRateLimiter: { limit: async () => ({ success: true }) } });
    const testEnv = {
      ...env,
      INTERNAL_SERVICE_TOKEN: INTERNAL_TOKEN,
      CORS_ORIGIN: 'http://localhost:9200',
    } as WorkerEnv;

    const optRootRes = await app.fetch(
      new Request('http://localhost:9201/internal', {
        method: 'OPTIONS',
        headers: {
          Origin: 'http://localhost:9200',
          Authorization: `Bearer ${INTERNAL_TOKEN}`,
          'x-actor': 'test-actor',
        },
      }),
      testEnv,
    );
    expect(optRootRes.status).toBe(405);
    assertNoCorsHeaders(optRootRes);

    const optRes = await app.fetch(
      new Request('http://localhost:9201/internal/crawl-runs', {
        method: 'OPTIONS',
        headers: {
          Origin: 'http://localhost:9200',
          Authorization: `Bearer ${INTERNAL_TOKEN}`,
          'x-actor': 'test-actor',
        },
      }),
      testEnv,
    );
    expect(optRes.status).toBe(405);
    assertNoCorsHeaders(optRes);

    const postRes = await app.fetch(
      new Request('http://localhost:9201/internal/writing-questions/lookup-hashes', {
        method: 'POST',
        headers: {
          Origin: 'http://localhost:9200',
          Authorization: `Bearer ${INTERNAL_TOKEN}`,
          'x-actor': 'test-actor',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ contentHashes: [] }),
      }),
      testEnv,
    );
    expect(postRes.status).toBe(200);
    assertNoCorsHeaders(postRes);

    const unauthUnknownRes = await app.fetch(
      new Request('http://localhost:9201/internal/definitely-not-a-route', {
        method: 'GET',
        headers: {
          Origin: 'http://localhost:9200',
        },
      }),
      testEnv,
    );
    expect(unauthUnknownRes.status).toBe(401);
    assertNoCorsHeaders(unauthUnknownRes);

    const authUnknownRes = await app.fetch(
      new Request('http://localhost:9201/internal/definitely-not-a-route', {
        method: 'GET',
        headers: {
          Origin: 'http://localhost:9200',
          Authorization: `Bearer ${INTERNAL_TOKEN}`,
          'x-actor': 'test-actor',
        },
      }),
      testEnv,
    );
    expect(authUnknownRes.status).toBe(404);
    expect(authUnknownRes.headers.get('content-type')).toContain('application/json');
    expect(await authUnknownRes.json()).toEqual({
      statusCode: 404,
      message: 'Cannot GET /internal/definitely-not-a-route',
      error: 'Not Found',
    });
    assertNoCorsHeaders(authUnknownRes);
  });
});
