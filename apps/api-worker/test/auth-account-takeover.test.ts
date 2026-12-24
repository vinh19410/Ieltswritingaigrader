import { env } from 'cloudflare:test';
import { authAccounts, authUsers, createD1Client } from '@writebuddy/db-d1';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { WorkerEnv } from '../src/env';
import { PASSWORD, bearerOf, clearAuthTables, openResetLink } from './auth-test-helpers';
import {
  EMAIL,
  WEB,
  errorOf,
  finish,
  harness,
  runToCallback,
  stubGoogle,
  type Harness,
} from './google-sign-in-helpers';
import { breakD1 } from './test-helpers';

const CREDENTIALS = { email: EMAIL, password: PASSWORD };
const NEW_PASSWORD = 'the real owner password';
const VERIFICATION_ON = { AUTH_REQUIRE_EMAIL_VERIFICATION: 'true' };

const db = () => createD1Client(env.DB, 'first-primary');

const providers = async () =>
  (await db().select().from(authAccounts)).map((row) => row.providerId).sort();

/** Verifies the address without a password reset, so the attacker's password survives. */
async function markEmailVerified() {
  await db().update(authUsers).set({ emailVerified: true }).where(eq(authUsers.email, EMAIL));
}

/** The victim signs in with Google and gets a working session. */
async function victimEntersWithGoogle(h: Harness): Promise<string> {
  const res = await finish(h, await runToCallback(h));
  const location = new URL(res.headers.get('location') ?? '');
  const ott = new URLSearchParams(location.hash.slice(1)).get('ott');
  const token = bearerOf(await h.post('/one-time-token/verify', { token: ott }));
  expect(await h.settingsStatus(token)).toBe(200);
  return token;
}

async function resetPassword(h: Harness, newPassword: string) {
  await h.post('/request-password-reset', { email: EMAIL, redirectTo: `${WEB}/reset-password` });
  const mail = h.emails().filter((msg) => msg.kind === 'reset').at(-1);
  const token = await openResetLink(h.request, mail!.url);
  return h.post('/reset-password', { token, newPassword });
}

/** An attacker registers the victim's email first and waits for the victim to join it. */
describe('Account pre-registration attack', () => {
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

  it('gives an attacker no way to mail the victim a verification link when the flag is off', async () => {
    const h = harness();
    const attacker = bearerOf(await h.signUp(EMAIL));

    expect((await h.post('/send-verification-email', { email: EMAIL })).status).toBe(404);
    expect((await h.request('/api/auth/verify-email?token=any')).status).toBe(404);
    expect(h.emails()).toHaveLength(0);
    expect(errorOf(await runToCallback(h))).toBe('account_not_linked');

    // The only way in is a reset from the mailbox, which already evicts the attacker.
    expect((await resetPassword(h, NEW_PASSWORD)).status).toBe(200);
    await victimEntersWithGoogle(h);
    expect(await h.settingsStatus(attacker)).toBe(401);
    expect((await h.post('/sign-in/email', CREDENTIALS)).status).toBe(401);
  });

  it('evicts the attacker on the first Google sign-in when the flag is off', async () => {
    const h = harness();
    const attacker = bearerOf(await h.signUp(EMAIL));
    // For example verified while the flag was on.
    await markEmailVerified();

    const victim = await victimEntersWithGoogle(h);
    expect(await h.settingsStatus(attacker)).toBe(401);
    expect((await h.post('/sign-in/email', CREDENTIALS)).status).toBe(401);
    expect(await providers()).toEqual(['google']);

    // Later Google sign-ins keep the sessions that are already open.
    await victimEntersWithGoogle(h);
    expect(await h.settingsStatus(victim)).toBe(200);
  });

  it('evicts the attacker on the first Google sign-in when the flag is on', async () => {
    const h = harness(VERIFICATION_ON);
    expect((await h.signUp(EMAIL)).status).toBe(200);
    const mail = h.emails().find((msg) => msg.kind === 'verify');
    const link = new URL(mail!.url);
    expect((await h.request(`${link.pathname}${link.search}`)).status).toBe(302);
    const attacker = bearerOf(await h.post('/sign-in/email', CREDENTIALS));
    expect(await h.settingsStatus(attacker)).toBe(200);

    await victimEntersWithGoogle(h);
    expect(await h.settingsStatus(attacker)).toBe(401);
    expect((await h.post('/sign-in/email', CREDENTIALS)).status).toBe(401);
    expect(await providers()).toEqual(['google']);
  });

  it('does not link Google while the old password or sessions cannot be removed', async () => {
    const healthy = harness();
    const attacker = bearerOf(await healthy.signUp(EMAIL));
    await markEmailVerified();

    for (const table of ['auth_accounts', 'auth_sessions']) {
      const DB = breakD1(env.DB, new RegExp(`^delete from "${table}"`, 'i'));
      const broken = harness({ DB } satisfies Partial<WorkerEnv>);
      expect(errorOf(await runToCallback(broken))).toBe('unable_to_link_account');
      expect(await providers()).toEqual(['credential']);
    }

    // The next attempt still goes through the clean-up.
    await victimEntersWithGoogle(healthy);
    expect(await healthy.settingsStatus(attacker)).toBe(401);
    expect(await providers()).toEqual(['google']);
  });

  it('lets the owner set a new password after linking Google', async () => {
    const h = harness();
    await h.signUp(EMAIL);
    await markEmailVerified();
    await victimEntersWithGoogle(h);

    expect((await resetPassword(h, NEW_PASSWORD)).status).toBe(200);
    expect(await providers()).toEqual(['credential', 'google']);
    const signIn = await h.post('/sign-in/email', { email: EMAIL, password: NEW_PASSWORD });
    expect(signIn.status).toBe(200);

    // Google is already linked, so signing in with it leaves the new password alone.
    await victimEntersWithGoogle(h);
    expect(await providers()).toEqual(['credential', 'google']);
  });
});
