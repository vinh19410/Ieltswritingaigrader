import { env } from 'cloudflare:test';
import { authAccounts, authUsers, createD1Client } from '@writebuddy/db-d1';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PASSWORD, bearerOf, clearAuthTables, openResetLink } from './auth-test-helpers';
import {
  API,
  AVATAR,
  EMAIL,
  NONCE,
  WEB,
  callback,
  errorOf,
  finish,
  harness,
  runToCallback,
  start,
  stubGoogle,
} from './google-sign-in-helpers';

describe('Google sign-in bridge', () => {
  beforeEach(async () => {
    await clearAuthTables(env.DB);
    for (const level of ['error', 'warn', 'info'] as const) {
      vi.spyOn(console, level).mockImplementation(() => undefined);
    }
    stubGoogle();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('completes the loop, expires the cookie and hands over a one-time code that works once', async () => {
    const h = harness();
    const callbackRes = await runToCallback(h);
    const res = await finish(h, callbackRes);

    expect(res.status).toBe(302);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('referrer-policy')).toBe('no-referrer');
    const location = new URL(res.headers.get('location') ?? '');
    expect(`${location.origin}${location.pathname}${location.search}`).toBe(`${WEB}/sso-callback`);
    const fragment = new URLSearchParams(location.hash.slice(1));
    expect(fragment.get('nonce')).toBe(NONCE);

    const expired = res.headers.getSetCookie();
    expect(expired).toHaveLength(1);
    expect(expired[0]).toMatch(/^__Secure-better-auth\.session_token=;/);
    expect(expired[0]).toMatch(/Max-Age=0/i);
    expect(expired[0]).toMatch(/HttpOnly/i);

    const verified = await h.post('/one-time-token/verify', { token: fragment.get('ott') });
    expect(verified.status).toBe(200);
    // The cookie is gone, yet the session handed to the web is alive.
    expect(await h.settingsStatus(bearerOf(verified))).toBe(200);
    const again = await h.post('/one-time-token/verify', { token: fragment.get('ott') });
    expect(again.status).toBe(400);

    const db = createD1Client(env.DB, 'first-primary');
    const users = await db.select().from(authUsers);
    expect(users).toHaveLength(1);
    expect(users[0]).toMatchObject({ email: EMAIL, name: 'Mai Tran', image: AVATAR });
    const [account] = await db.select().from(authAccounts);
    const noTokens = { accessToken: null, refreshToken: null, idToken: null };
    expect(account).toMatchObject({ providerId: 'google', ...noTokens });

    // Better Auth would refresh the stored tokens on a later sign-in.
    await finish(h, await runToCallback(h));
    const later = await db.select().from(authAccounts);
    expect(later).toHaveLength(1);
    expect(later[0]).toMatchObject(noTokens);
  });

  it('uses a neutral name when Google sends none and drops foreign avatars', async () => {
    stubGoogle({ name: '', picture: 'https://evil.example/a.png' });
    const res = await runToCallback(harness());
    expect(res.headers.get('location')).toContain('/auth/google/finish');
    const [user] = await createD1Client(env.DB, 'first-primary').select().from(authUsers);
    expect(user).toMatchObject({ name: 'Learner', image: null });
  });

  it('rejects a callback without the state cookie', async () => {
    const h = harness();
    const { state } = await start(h);
    const res = await callback(h, state, '');
    expect(res.status).toBe(302);
    expect(errorOf(res)).toBeTruthy();
    expect(await createD1Client(env.DB, 'first-primary').select().from(authUsers)).toHaveLength(0);
  });

  it('rejects malformed nonces, a missing session and a missing Google configuration', async () => {
    const h = harness();
    for (const nonce of ['', 'short', `${'a'.repeat(30)}%23x`, 'a'.repeat(65)]) {
      expect((await h.request(`/auth/google/start?nonce=${nonce}`)).status).toBe(400);
      expect((await h.request(`/auth/google/finish?nonce=${nonce}`)).status).toBe(400);
    }
    const noSession = await h.request(`/auth/google/finish?nonce=${NONCE}`);
    expect(errorOf(noSession)).toBe('no_session');

    const unconfigured = harness({ GOOGLE_CLIENT_ID: '' });
    expect((await unconfigured.request(`/auth/google/start?nonce=${NONCE}`)).status).toBe(503);
  });

  it('refuses to link an unverified password account until its owner resets the password', async () => {
    const h = harness();
    expect((await h.signUp(EMAIL)).status).toBe(200);
    expect(errorOf(await runToCallback(h))).toBe('account_not_linked');

    await h.post('/request-password-reset', {
      email: EMAIL,
      redirectTo: `${WEB}/reset-password`,
    });
    const token = await openResetLink(h.request, h.emails()[0]!.url);
    expect((await h.post('/reset-password', { token, newPassword: PASSWORD })).status).toBe(200);

    const res = await finish(h, await runToCallback(h));
    expect(res.headers.get('location')).toContain('#ott=');
    const db = createD1Client(env.DB, 'first-primary');
    expect(await db.select().from(authUsers)).toHaveLength(1);
    const providers = (await db.select().from(authAccounts)).map((row) => row.providerId).sort();
    expect(providers).toEqual(['google']);
  });

  it('limits starts per IP and reports it on the web callback page', async () => {
    const h = harness();
    const go = () =>
      h.request(`/auth/google/start?nonce=${NONCE}`, {
        headers: { 'cf-connecting-ip': '198.51.100.9' },
      });
    for (let i = 0; i < 60; i += 1) {
      expect((await go()).headers.get('location')).toContain('accounts.google.com');
    }
    expect(errorOf(await go())).toBe('rate_limited');
  });
});
