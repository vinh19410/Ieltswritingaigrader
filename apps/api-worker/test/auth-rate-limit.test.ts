import { env } from 'cloudflare:test';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PASSWORD, WEB, clearAuthTables, makeAuthHarness } from './auth-test-helpers';
import { breakD1 } from './test-helpers';

const START = Date.parse('2026-12-24T08:00:00.000Z');
const SCHOOL_IP = '198.51.100.1';
type Harness = ReturnType<typeof makeAuthHarness>;

/** An invalid email is refused before password hashing, which keeps this fast. */
const attempt = (h: Harness, ip = SCHOOL_IP) =>
  h.post(
    '/sign-in/email',
    { email: 'not-an-email', password: PASSWORD },
    { 'cf-connecting-ip': ip },
  );

const storedKeys = async () => {
  const { results } = await env.DB.prepare('SELECT key FROM auth_rate_limits ORDER BY key').all<{
    key: string;
  }>();
  return results.map((row) => row.key);
};

describe('auth rate limit', () => {
  beforeEach(async () => {
    await clearAuthTables(env.DB);
    vi.useFakeTimers({ toFake: ['Date'], now: START });
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('never blocks a school that stays under the limit without ever pausing', async () => {
    const h = makeAuthHarness();
    // One sign-in every 10 seconds is 30 per window, half of what is allowed.
    for (let i = 0; i < 90; i += 1) {
      vi.setSystemTime(START + i * 10_000);
      expect((await attempt(h)).status, `request ${i + 1}`).toBe(400);
    }
  });

  it('counts from zero again when the window ends, however often it was hit while blocked', async () => {
    const h = makeAuthHarness();
    for (let i = 0; i < 60; i += 1) expect((await attempt(h)).status).toBe(400);

    vi.setSystemTime(START + 200_000);
    const blocked = await attempt(h);
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get('retry-after')).toBe('100');
    vi.setSystemTime(START + 299_999);
    expect((await attempt(h)).status).toBe(429);

    vi.setSystemTime(START + 300_000);
    for (let i = 0; i < 60; i += 1) expect((await attempt(h)).status).toBe(400);
    expect((await attempt(h)).status).toBe(429);
  });

  it('lets exactly the allowed number of simultaneous requests through', async () => {
    const h = makeAuthHarness();
    const replies = await Promise.all(Array.from({ length: 80 }, () => attempt(h)));
    expect(replies.filter((reply) => reply.status === 400)).toHaveLength(60);
    expect(replies.filter((reply) => reply.status === 429)).toHaveLength(20);
  });

  it('removes finished counters once a new window starts', async () => {
    const h = makeAuthHarness();
    await attempt(h, '198.51.100.7');
    await attempt(h, '198.51.100.8');
    expect(await storedKeys()).toHaveLength(2);

    vi.setSystemTime(START + 300_000);
    await attempt(h, '198.51.100.9');
    expect(await storedKeys()).toEqual(['198.51.100.9|/sign-in/email']);
  });

  it('answers 404 for unknown paths, methods and spellings without touching D1', async () => {
    const h = makeAuthHarness({ DB: breakD1(env.DB, /./) });
    const unknown: Array<[string, string]> = [
      ...Array.from({ length: 150 }, (_, i): [string, string] => ['GET', `/zz${i}`]),
      ['GET', '/sign-in/email'],
      ['POST', '/get-session'],
      ['POST', '/sign-in/%65mail'],
      ['POST', '/sign-in/email/'],
      ['POST', '//sign-in/email'],
      ['POST', '/sign-in/social/x'],
      ['GET', '/callback/github'],
      ['GET', '/reset-password/'],
      ['GET', '/reset-password/a/b'],
      ['GET', '/list-sessions'],
      ['POST', '/get-access-token'],
      ['GET', '/error'],
      ['POST', '/send-verification-email'],
      ['GET', '/verify-email'],
      ['GET', '/one-time-token/generate'],
    ];
    for (const [method, path] of unknown) {
      const res = await h.request(`/api/auth${path}`, {
        method,
        headers: { origin: WEB, 'content-type': 'application/json' },
        body: method === 'POST' ? '{}' : undefined,
      });
      expect(res.status, `${method} ${path}`).toBe(404);
      await res.body?.cancel();
    }
    expect(await storedKeys()).toEqual([]);
  });

  it('counts every reset link of one visitor under a single key', async () => {
    const h = makeAuthHarness();
    const callbackURL = encodeURIComponent(`${WEB}/reset-password`);
    for (let i = 0; i < 20; i += 1) {
      const res = await h.request(`/api/auth/reset-password/guess${i}?callbackURL=${callbackURL}`, {
        headers: { 'cf-connecting-ip': SCHOOL_IP },
      });
      expect(res.headers.get('location')).toBe(`${WEB}/reset-password?error=INVALID_TOKEN`);
    }
    expect(await storedKeys()).toEqual([`${SCHOOL_IP}|/reset-password/:token`]);
  });

  it('keeps the health endpoint open', async () => {
    const res = await makeAuthHarness().request('/api/auth/ok');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });
});
