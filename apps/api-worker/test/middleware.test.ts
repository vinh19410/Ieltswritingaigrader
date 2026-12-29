import { env } from 'cloudflare:test';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { createAuthMiddleware } from '../src/middleware/auth';
import { resolveD1ReadMode } from '../src/middleware/d1-mode';
import { errorHandler, notFoundHandler } from '../src/middleware/error-handler';
import { createOptionalAuthMiddleware } from '../src/middleware/optional-auth';
import type { AppEnv } from '../src/types';

describe('Core middleware (d1-mode, auth, optional-auth, error-handler)', () => {
  it('enforces first-unconstrained ONLY on the 3 public read groups and first-primary elsewhere', () => {
    expect(resolveD1ReadMode('GET', '/writing-questions')).toBe('first-unconstrained');
    expect(resolveD1ReadMode('GET', '/writing-questions/123/writing-guide')).toBe('first-unconstrained');
    expect(resolveD1ReadMode('GET', '/leaderboard')).toBe('first-unconstrained');
    expect(resolveD1ReadMode('POST', '/vocabulary/lookup')).toBe('first-unconstrained');

    expect(resolveD1ReadMode('GET', '/health')).toBe('first-primary');
    expect(resolveD1ReadMode('POST', '/email-leads')).toBe('first-primary');
    expect(resolveD1ReadMode('POST', '/writing-questions')).toBe('first-primary');
    expect(resolveD1ReadMode('GET', '/subscription')).toBe('first-primary');
    expect(resolveD1ReadMode('POST', '/payment/webhook/sepay')).toBe('first-primary');
  });

  it('validates Bearer tokens in auth and falls back to null in optional-auth', async () => {
    const testApp = new Hono<AppEnv>();
    const verifyAuthToken = async (token: string) => {
      if (token === 'valid-tok') return { sub: 'user_123' };
      if (token === 'no-sub-tok') return { sub: '' };
      if (token === 'outage-tok') throw new Error('D1 outage');
      return null;
    };

    testApp.get('/protected', createAuthMiddleware({ verifyAuthToken }), (c) =>
      c.json({ userId: c.get('userId') }),
    );
    testApp.get('/optional', createOptionalAuthMiddleware({ verifyAuthToken }), (c) =>
      c.json({ userId: c.get('userId') }),
    );
    testApp.onError(errorHandler);

    const noHeader = await testApp.request('/protected', undefined, env);
    expect(noHeader.status).toBe(401);

    const badTok = await testApp.request(
      '/protected',
      { headers: { authorization: 'Bearer invalid' } },
      env,
    );
    expect(badTok.status).toBe(401);

    // Only an invalid token is a 401; an outage must not sign people out.
    const outage = await testApp.request(
      '/protected',
      { headers: { authorization: 'Bearer outage-tok' } },
      env,
    );
    expect(outage.status).toBe(500);

    const optOutage = await testApp.request(
      '/optional',
      { headers: { authorization: 'Bearer outage-tok' } },
      env,
    );
    expect(await optOutage.json()).toEqual({ userId: null });

    const noSub = await testApp.request(
      '/protected',
      { headers: { authorization: 'Bearer no-sub-tok' } },
      env,
    );
    expect(noSub.status).toBe(401);

    const ok = await testApp.request(
      '/protected',
      { headers: { authorization: 'Bearer valid-tok' } },
      env,
    );
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ userId: 'user_123' });

    const optAnon = await testApp.request('/optional', undefined, env);
    expect(await optAnon.json()).toEqual({ userId: null });

    const optBad = await testApp.request(
      '/optional',
      { headers: { authorization: 'Bearer invalid' } },
      env,
    );
    expect(await optBad.json()).toEqual({ userId: null });

    const optOk = await testApp.request(
      '/optional',
      { headers: { authorization: 'Bearer valid-tok' } },
      env,
    );
    expect(await optOk.json()).toEqual({ userId: 'user_123' });
  });

  it('formats HTTPException, ZodError, and unexpected 500 errors consistently', async () => {
    const testApp = new Hono<AppEnv>();
    testApp.get('/http', () => {
      throw new HTTPException(404, { message: 'Missing item' });
    });
    testApp.get('/zod', () => {
      z.object({ count: z.number() }).parse({ count: 'nope' });
      return new Response('ok');
    });
    testApp.get('/boom', () => {
      throw new Error('secret stack detail');
    });
    testApp.onError(errorHandler);

    const r1 = await testApp.request('/http', undefined, env);
    expect(r1.status).toBe(404);
    expect(await r1.json()).toEqual({
      statusCode: 404,
      message: 'Missing item',
      error: 'Not Found',
    });

    const r2 = await testApp.request('/zod', undefined, env);
    expect(r2.status).toBe(400);
    expect(await r2.json()).toMatchObject({
      statusCode: 400,
      error: 'Bad Request',
    });

    const r3 = await testApp.request('/boom', undefined, env);
    expect(r3.status).toBe(500);
    expect(await r3.json()).toEqual({
      statusCode: 500,
      message: 'Internal server error',
      error: 'Internal Server Error',
    });
  });

  it('fails closed (500) without BETTER_AUTH_SECRET and answers 401 for a malformed token', async () => {
    const testApp = new Hono<AppEnv>();
    testApp.get('/protected', createAuthMiddleware(), (c) =>
      c.json({ userId: c.get('userId') }),
    );
    testApp.onError(errorHandler);

    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      const missingSecretRes = await testApp.request(
        'http://localhost:9201/protected',
        { headers: { authorization: 'Bearer token.sig' } },
        { ...env, BETTER_AUTH_SECRET: '' },
      );
      expect(missingSecretRes.status).toBe(500);
      expect(JSON.stringify(errorSpy.mock.calls.map((args) => args.map(String)))).toContain(
        'BETTER_AUTH_SECRET',
      );

      const malformedRes = await testApp.request(
        'http://localhost:9201/protected',
        { headers: { authorization: 'Bearer not-a-valid-token' } },
        { ...env, BETTER_AUTH_SECRET: 'test-only-secret-with-at-least-32-characters' },
      );
      expect(malformedRes.status).toBe(401);
    } finally {
      errorSpy.mockRestore();
    }
  });

  it('returns consistent JSON 404 from notFoundHandler and truncates paths longer than 200 chars', async () => {
    const testApp = new Hono<AppEnv>();
    testApp.notFound(notFoundHandler);
    testApp.onError(errorHandler);

    const getRes = await testApp.request('/unknown', undefined, env);
    expect(getRes.status).toBe(404);
    expect(getRes.headers.get('content-type')).toContain('application/json');
    expect(await getRes.json()).toEqual({
      statusCode: 404,
      message: 'Cannot GET /unknown',
      error: 'Not Found',
    });

    const postRes = await testApp.request('/missing/resource', { method: 'POST' }, env);
    expect(postRes.status).toBe(404);
    expect(postRes.headers.get('content-type')).toContain('application/json');
    expect(await postRes.json()).toEqual({
      statusCode: 404,
      message: 'Cannot POST /missing/resource',
      error: 'Not Found',
    });

    const exactLimitPath = `/${'a'.repeat(199)}`;
    expect(exactLimitPath.length).toBe(200);
    const exactRes = await testApp.request(exactLimitPath, undefined, env);
    expect(exactRes.status).toBe(404);
    expect(exactRes.headers.get('content-type')).toContain('application/json');
    expect(await exactRes.json()).toEqual({
      statusCode: 404,
      message: `Cannot GET ${exactLimitPath}`,
      error: 'Not Found',
    });

    const longPath = `/${'x'.repeat(250)}`;
    const longRes = await testApp.request(longPath, undefined, env);
    expect(longRes.status).toBe(404);
    expect(longRes.headers.get('content-type')).toContain('application/json');
    expect(await longRes.json()).toEqual({
      statusCode: 404,
      message: `Cannot GET ${longPath.slice(0, 200)}...`,
      error: 'Not Found',
    });
  });
});
