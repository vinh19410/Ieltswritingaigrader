import { env } from 'cloudflare:test';
import { authAccounts, authUsers, createD1Client } from '@writebuddy/db-d1';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { WorkerEnv } from '../src/env';
import {
  PASSWORD,
  WEB,
  bearerOf,
  clearAuthTables,
  cookieHeader,
  makeAuthHarness,
  openResetLink,
} from './auth-test-helpers';
import { breakD1 } from './test-helpers';

const RESET_REDIRECT = `${WEB}/reset-password`;
const EMAIL = 'lan@example.com';

function findUser(email = EMAIL) {
  return createD1Client(env.DB, 'first-primary')
    .select()
    .from(authUsers)
    .where(eq(authUsers.email, email))
    .get();
}

describe('Better Auth integration (real library, real D1)', () => {
  let errorSpy: ReturnType<typeof vi.spyOn>;
  let warnSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(async () => {
    await clearAuthTables(env.DB);
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    errorSpy.mockRestore();
    warnSpy.mockRestore();
  });

  it('signs up, opens an app route with the bearer token and announces the new user', async () => {
    const h = makeAuthHarness();
    const reply = await h.signUp(EMAIL);
    expect(reply.status).toBe(200);

    const res = await h.request('/user-settings', {
      headers: { authorization: `Bearer ${bearerOf(reply)}` },
    });
    expect(res.status).toBe(200);
    await res.body?.cancel();

    const session = await h.request('/api/auth/get-session', {
      headers: { authorization: `Bearer ${bearerOf(reply)}`, origin: WEB },
    });
    const user = await findUser();
    expect(await session.json()).toMatchObject({ user: { id: user?.id, email: EMAIL } });

    const welcome = h.sent.filter((msg) => msg.type === 'discord.welcome');
    expect(welcome).toHaveLength(1);
    expect(JSON.stringify(welcome[0])).toContain(user?.id);
  });

  it('answers 401 for a wrong token, an unsigned raw token and a cookie without a bearer', async () => {
    const h = makeAuthHarness();
    const reply = await h.signUp(EMAIL);
    const rawToken = reply.body?.token;
    if (typeof rawToken !== 'string') throw new Error('Expected a raw session token in the body');

    expect(await h.settingsStatus('not-a-token')).toBe(401);
    expect(await h.settingsStatus(rawToken)).toBe(401);

    const cookieOnly = await h.request('/user-settings', {
      headers: { cookie: cookieHeader(reply.headers) },
    });
    expect(cookieOnly.status).toBe(401);
  });

  it('answers 500, not 401, when D1 fails while reading the session', async () => {
    const h = makeAuthHarness();
    const token = bearerOf(await h.signUp(EMAIL));
    const broken = makeAuthHarness({ DB: breakD1(env.DB, /auth_sessions/) });

    expect(await broken.settingsStatus(token)).toBe(500);
    expect(await h.settingsStatus(token)).toBe(200);
  });

  it('rejects a duplicate email in another letter case with 422', async () => {
    const h = makeAuthHarness();
    expect((await h.signUp(EMAIL)).status).toBe(200);
    expect((await h.signUp('LAN@Example.com')).status).toBe(422);
  });

  it('still signs up when the welcome message cannot be queued', async () => {
    const h = makeAuthHarness({
      EVENTS_QUEUE: {
        send: async () => {
          throw new Error('queue down');
        },
      } as unknown as WorkerEnv['EVENTS_QUEUE'],
    });
    const reply = await h.signUp(EMAIL);
    expect(reply.status).toBe(200);
    expect(await h.settingsStatus(bearerOf(reply))).toBe(200);
  });

  it('answers a reset request identically for known and unknown emails', async () => {
    const h = makeAuthHarness();
    await h.signUp(EMAIL);

    const known = await h.post('/request-password-reset', {
      email: EMAIL,
      redirectTo: RESET_REDIRECT,
    });
    const unknown = await h.post('/request-password-reset', {
      email: 'nobody@example.com',
      redirectTo: RESET_REDIRECT,
    });
    expect(known.status).toBe(200);
    expect(unknown.status).toBe(known.status);
    expect(unknown.body).toEqual(known.body);

    expect(h.emails()).toHaveLength(1);
    expect(h.emails()[0]).toMatchObject({ kind: 'reset', to: EMAIL });
    // The name is whatever the person who registered the address typed.
    expect(JSON.stringify(h.emails()[0])).not.toContain('Lan Nguyen');
    expect(h.emails()[0]?.sendKey).toMatch(/^[a-f0-9]{64}$/);
  });

  it('resets the password once, revokes old sessions and marks the email verified', async () => {
    const h = makeAuthHarness();
    const oldToken = bearerOf(await h.signUp(EMAIL));
    await h.post('/request-password-reset', { email: EMAIL, redirectTo: RESET_REDIRECT });
    const token = await openResetLink(h.request, h.emails()[0]!.url);

    const reset = await h.post('/reset-password', { token, newPassword: 'another good password' });
    expect(reset.status).toBe(200);
    expect(await h.settingsStatus(oldToken)).toBe(401);
    expect((await findUser())?.emailVerified).toBe(true);

    const again = await h.post('/reset-password', { token, newPassword: 'third good password' });
    expect(again.status).toBe(400);
    expect(again.body).toMatchObject({ code: 'INVALID_TOKEN' });

    expect((await h.post('/sign-in/email', { email: EMAIL, password: PASSWORD })).status).toBe(401);
    const signIn = await h.post('/sign-in/email', {
      email: EMAIL,
      password: 'another good password',
    });
    expect(signIn.status).toBe(200);
  });

  it('reports a successful reset even when marking the email verified fails', async () => {
    const h = makeAuthHarness();
    await h.signUp(EMAIL);
    await h.post('/request-password-reset', { email: EMAIL, redirectTo: RESET_REDIRECT });
    const token = await openResetLink(h.request, h.emails()[0]!.url);

    const broken = makeAuthHarness({ DB: breakD1(env.DB, /^update "auth_users"/i) });
    const newPassword = 'another good password';
    expect((await broken.post('/reset-password', { token, newPassword })).status).toBe(200);
    expect((await findUser())?.emailVerified).toBe(false);
    expect((await h.post('/sign-in/email', { email: EMAIL, password: newPassword })).status).toBe(200);

    const logged = errorSpy.mock.calls.flat().map(String).join('\n');
    expect(logged).toContain('Could not finish the password reset clean-up');
    expect(logged).not.toContain(EMAIL);
  });

  it('lets a user without any account row set a password and sign in', async () => {
    const h = makeAuthHarness();
    const db = createD1Client(env.DB, 'first-primary');
    await db.insert(authUsers).values({
      id: 'user_migrated_1',
      name: 'Migrated',
      email: 'migrated@example.com',
      emailVerified: true,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    });

    await h.post('/request-password-reset', {
      email: 'migrated@example.com',
      redirectTo: RESET_REDIRECT,
    });
    const token = await openResetLink(h.request, h.emails()[0]!.url);
    expect((await h.post('/reset-password', { token, newPassword: PASSWORD })).status).toBe(200);

    const signIn = await h.post('/sign-in/email', {
      email: 'migrated@example.com',
      password: PASSWORD,
    });
    expect(signIn.status).toBe(200);
    expect(await h.settingsStatus(bearerOf(signIn))).toBe(200);
    const accounts = await db.select().from(authAccounts);
    expect(accounts.map((row) => [row.userId, row.providerId])).toEqual([
      ['user_migrated_1', 'credential'],
    ]);
  });

  it('drops an image sent at sign-up and rejects empty or oversized names', async () => {
    const h = makeAuthHarness();
    expect((await h.signUp(EMAIL, { image: 'javascript:alert(1)' })).status).toBe(200);
    expect((await findUser())?.image).toBeNull();

    // The same answer for a registered and a free email: names are checked first.
    for (const email of [EMAIL, 'free@example.com']) {
      for (const name of ['   ', 'x'.repeat(101)]) {
        const reply = await h.signUp(email, { name });
        expect(reply.status).toBe(400);
        expect(reply.body).toMatchObject({ code: 'INVALID_NAME' });
      }
    }
  });

  it('renames a user but refuses a direct image change', async () => {
    const h = makeAuthHarness();
    const headers = { authorization: `Bearer ${bearerOf(await h.signUp(EMAIL))}` };

    expect((await h.post('/update-user', { name: '  Mai Tran ' }, headers)).status).toBe(200);
    expect((await findUser())?.name).toBe('Mai Tran');

    const image = await h.post('/update-user', { image: 'https://evil.example/x.png' }, headers);
    expect(image.status).toBe(400);
    expect(image.body).toMatchObject({ code: 'IMAGE_NOT_ALLOWED' });
    const blank = await h.post('/update-user', { name: ' ' }, headers);
    expect(blank.body).toMatchObject({ code: 'INVALID_NAME' });
  });

  it('rejects an untrusted origin with 403', async () => {
    const h = makeAuthHarness();
    await h.signUp(EMAIL);
    const credentials = { email: EMAIL, password: PASSWORD };
    // Browsers attach cookies or fetch metadata; Better Auth checks the origin then.
    const evil = { origin: 'https://evil.example', cookie: 'a=b' };

    expect((await h.post('/sign-in/email', credentials, evil)).status).toBe(403);
  });

  it('sends reset links to the reset page of the web app only', async () => {
    const h = makeAuthHarness();
    await h.signUp(EMAIL);
    const refused = [
      'https://evil.example/steal',
      `${WEB}/`,
      `${WEB}/practice`,
      `${WEB}/reset-password/`,
      `${WEB}/reset-password?next=https://evil.example`,
      '/reset-password',
      undefined,
    ];

    for (const [index, redirectTo] of refused.entries()) {
      const reply = await h.post(
        '/request-password-reset',
        { email: EMAIL, redirectTo },
        // One IP each, to stay under the rate limit.
        { 'cf-connecting-ip': `198.51.100.${index + 1}` },
      );
      expect(reply.status, String(redirectTo)).toBe(403);
      expect(reply.body).toMatchObject({ code: 'INVALID_REDIRECT_URL' });
    }
    expect(h.emails()).toHaveLength(0);

    const accepted = { email: EMAIL, redirectTo: RESET_REDIRECT };
    expect((await h.post('/request-password-reset', accepted)).status).toBe(200);
    expect(h.emails()).toHaveLength(1);
  });

  it('limits sign-in per IP and leaves other IPs alone', async () => {
    const h = makeAuthHarness();
    const attempt = (ip: string) =>
      h.post(
        '/sign-in/email',
        // An invalid email is refused before password hashing, which keeps this fast.
        { email: 'not-an-email', password: PASSWORD },
        { 'cf-connecting-ip': ip },
      );

    for (let i = 0; i < 60; i += 1) {
      expect((await attempt('198.51.100.1')).status).toBe(400);
    }
    const limited = await attempt('198.51.100.1');
    expect(limited.status).toBe(429);
    expect(Number(limited.headers.get('retry-after'))).toBeGreaterThan(0);
    expect(limited.headers.get('access-control-allow-origin')).toBe(WEB);
    expect((await attempt('198.51.100.2')).status).toBe(400);
  });

  it('holds sign-in until the emailed link is opened when verification is required', async () => {
    const h = makeAuthHarness({ AUTH_REQUIRE_EMAIL_VERIFICATION: 'true' });
    const credentials = { email: EMAIL, password: PASSWORD };

    const reply = await h.signUp(EMAIL);
    expect(reply.status).toBe(200);
    expect(reply.body).toMatchObject({ token: null });
    expect((await h.post('/sign-in/email', credentials)).status).toBe(403);

    const mail = h.emails().find((msg) => msg.kind === 'verify');
    if (!mail) throw new Error('Expected a verification email');
    const link = new URL(mail.url);
    expect(link.searchParams.get('callbackURL')).toBe(`${WEB}/sign-in`);
    const opened = await h.request(`${link.pathname}${link.search}`);
    expect(opened.status).toBe(302);
    expect(opened.headers.get('location')).toBe(`${WEB}/sign-in`);
    expect((await h.post('/sign-in/email', credentials)).status).toBe(200);

    const duplicate = await h.signUp(EMAIL);
    expect(duplicate.status).toBe(200);
    expect(duplicate.body).toMatchObject({ token: null });
  });

  it('refuses to run without a strong secret instead of using a default one', async () => {
    for (const secret of [undefined, '', 'too-short']) {
      const h = makeAuthHarness({ BETTER_AUTH_SECRET: secret });
      expect((await h.signUp(EMAIL)).status).toBe(500);
      expect(await h.settingsStatus('any.token')).toBe(500);
    }
    expect(await findUser()).toBeUndefined();
  });

  it('requires Turnstile for sign-up and reset but not for sign-in', async () => {
    await makeAuthHarness().signUp(EMAIL);
    const h = makeAuthHarness({ TURNSTILE_SECRET_KEY: 'turnstile-test-secret' });

    expect((await h.signUp('new@example.com')).status).toBe(400);
    const reset = await h.post('/request-password-reset', {
      email: EMAIL,
      redirectTo: RESET_REDIRECT,
    });
    expect(reset.status).toBe(400);
    expect((await h.post('/sign-in/email', { email: EMAIL, password: PASSWORD })).status).toBe(200);

    const verify = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
      Response.json({ success: true }),
    );
    vi.stubGlobal('fetch', verify);
    const passed = await h.post(
      '/sign-up/email',
      { email: 'new@example.com', password: PASSWORD, name: 'New' },
      { 'x-captcha-response': 'widget-token' },
    );
    expect(passed.status).toBe(200);
    expect(String(verify.mock.calls[0]?.[0])).toContain('challenges.cloudflare.com');
  });

  it('keeps unused endpoints closed', async () => {
    const h = makeAuthHarness();
    const headers = { authorization: `Bearer ${bearerOf(await h.signUp(EMAIL))}` };
    for (const path of ['/change-password', '/link-social', '/unlink-account']) {
      expect((await h.post(path, {}, headers)).status).toBe(404);
    }
    const ott = await h.request('/api/auth/one-time-token/generate', { headers });
    expect(ott.status).toBe(404);
  });

  it('exposes set-auth-token next to the other CORS headers and never logs emails or tokens', async () => {
    const h = makeAuthHarness();
    const reply = await h.signUp(EMAIL);
    const exposed = reply.headers.get('access-control-expose-headers') ?? '';
    expect(exposed).toContain('set-auth-token');
    expect(exposed).toContain('Retry-After');

    const token = bearerOf(reply);
    const broken = makeAuthHarness({ DB: breakD1(env.DB, /auth_users/) });
    await broken.post('/sign-in/email', { email: EMAIL, password: PASSWORD });
    await broken.settingsStatus(token);
    const logged = [...errorSpy.mock.calls, ...warnSpy.mock.calls]
      .flat()
      .map((arg) => (arg instanceof Error ? `${arg.message} ${arg.stack}` : JSON.stringify(arg)))
      .join('\n');
    expect(logged).not.toBe('');
    expect(logged).not.toContain(EMAIL);
    expect(logged).not.toContain(token.split('.')[0]);
  });

  it('answers a CORS preflight that asks for the captcha header', async () => {
    const res = await makeAuthHarness().request('/api/auth/sign-up/email', {
      method: 'OPTIONS',
      headers: {
        origin: WEB,
        'access-control-request-method': 'POST',
        'access-control-request-headers': 'content-type, x-captcha-response',
      },
    });
    expect(res.status).toBeLessThan(300);
    expect(res.headers.get('access-control-allow-headers')).toContain('x-captcha-response');
  });
});
