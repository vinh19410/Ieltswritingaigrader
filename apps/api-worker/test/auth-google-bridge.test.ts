import { env } from 'cloudflare:test';
import { authAccounts, authUsers, createD1Client } from '@writebuddy/db-d1';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  PASSWORD,
  bearerOf,
  clearAuthTables,
  cookieHeader,
  makeAuthHarness,
  openResetLink,
} from './auth-test-helpers';

const API = 'https://api.example.com';
const WEB = 'https://web.example.com';
const NONCE = 'nonce_0123456789-abcdefXYZ';
const EMAIL = 'mai@example.com';
const AVATAR = 'https://lh3.googleusercontent.com/a/photo';

const harness = (overrides = {}) =>
  makeAuthHarness({
    BETTER_AUTH_URL: API,
    WEB_APP_ORIGIN: WEB,
    CORS_ORIGIN: WEB,
    GOOGLE_CLIENT_ID: 'google-client-id',
    GOOGLE_CLIENT_SECRET: 'google-client-secret',
    ...overrides,
  });
type Harness = ReturnType<typeof harness>;

const base64Url = (value: unknown) =>
  btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

function stubGoogle(profile: Record<string, unknown> = {}) {
  const now = Math.floor(Date.now() / 1000);
  const idToken = [
    base64Url({ alg: 'RS256', typ: 'JWT' }),
    base64Url({
      iss: 'https://accounts.google.com',
      aud: 'google-client-id',
      sub: 'google-sub-1',
      email: EMAIL,
      email_verified: true,
      name: 'Mai Tran',
      picture: AVATAR,
      iat: now,
      exp: now + 3600,
      ...profile,
    }),
    'signature',
  ].join('.');
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = input instanceof Request ? input.url : String(input);
    if (!url.startsWith('https://oauth2.googleapis.com/token')) {
      throw new Error(`Unexpected outbound call to ${url}`);
    }
    return Response.json({
      access_token: 'google-access-token',
      id_token: idToken,
      token_type: 'Bearer',
      expires_in: 3600,
      scope: 'openid email profile',
    });
  });
  vi.stubGlobal('fetch', fetchMock);
}

async function start(h: Harness) {
  const res = await h.request(`/auth/google/start?nonce=${NONCE}`);
  expect(res.status).toBe(302);
  const google = new URL(res.headers.get('location') ?? '');
  expect(google.origin).toBe('https://accounts.google.com');
  expect(google.searchParams.get('redirect_uri')).toBe(`${API}/api/auth/callback/google`);
  return { state: google.searchParams.get('state') ?? '', cookie: cookieHeader(res.headers) };
}

function callback(h: Harness, state: string, cookie: string) {
  return h.request(`/api/auth/callback/google?code=google-code&state=${encodeURIComponent(state)}`, {
    headers: cookie ? { cookie } : {},
  });
}

/** Runs start → Google callback and returns the callback response. */
async function runToCallback(h: Harness) {
  const { state, cookie } = await start(h);
  return callback(h, state, cookie);
}

async function finish(h: Harness, callbackRes: Response) {
  const location = new URL(callbackRes.headers.get('location') ?? '');
  expect(`${location.origin}${location.pathname}`).toBe(`${API}/auth/google/finish`);
  return h.request(`${location.pathname}${location.search}`, {
    headers: { cookie: cookieHeader(callbackRes.headers) },
  });
}

const errorOf = (res: Response) => {
  const url = new URL(res.headers.get('location') ?? '');
  expect(`${url.origin}${url.pathname}`).toBe(`${WEB}/sso-callback`);
  return url.searchParams.get('error');
};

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
    expect(account?.accessToken).toBeTruthy();
    expect(account?.accessToken).not.toContain('google-access-token');
  });

  it('falls back to the email prefix without a Google name and drops foreign avatars', async () => {
    stubGoogle({ name: '', picture: 'https://evil.example/a.png' });
    const res = await runToCallback(harness());
    expect(res.headers.get('location')).toContain('/auth/google/finish');
    const [user] = await createD1Client(env.DB, 'first-primary').select().from(authUsers);
    expect(user).toMatchObject({ name: 'mai', image: null });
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
    expect(providers).toEqual(['credential', 'google']);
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
