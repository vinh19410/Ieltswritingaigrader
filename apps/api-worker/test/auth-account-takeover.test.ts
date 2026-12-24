import { env } from 'cloudflare:test';
import { authAccounts, authSessions, authUsers, createD1Client } from '@writebuddy/db-d1';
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
import { breakD1, interleaveD1 } from './test-helpers';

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

  // The attacker's password was right when checked; the owner acts before the session is stored.
  describe.each([
    ['off', {}],
    ['on', VERIFICATION_ON],
  ])('while the attacker is signing in, with the flag %s', (_flag, flagEnv) => {
    const INSERT_SESSION = /^insert into "auth_sessions"/i;
    const UPDATE_PASSWORD = /^update "auth_accounts"/i;

    /** The registered victim, and an app whose D1 lets `action` in at `pattern`. */
    async function setUp(pattern: RegExp, action: (h: Harness) => Promise<unknown>) {
      const h = harness(flagEnv);
      await h.signUp(EMAIL);
      await markEmailVerified();
      const ran = vi.fn(async () => void (await action(h)));
      return { h, ran, DB: interleaveD1(env.DB, pattern, ran) };
    }

    const sessionCount = async () => (await db().select().from(authSessions)).length;

    it('refuses the session when Google was linked meanwhile', async () => {
      let victim = '';
      const { ran, h, DB } = await setUp(INSERT_SESSION, async (owner) => {
        victim = await victimEntersWithGoogle(owner);
      });

      const attacker = await harness({ ...flagEnv, DB }).post('/sign-in/email', CREDENTIALS);

      expect(ran).toHaveBeenCalledOnce();
      expect(attacker.status).toBe(401);
      expect(attacker.body?.code).toBe('INVALID_EMAIL_OR_PASSWORD');
      expect(attacker.headers.get('set-auth-token')).toBeNull();
      expect(attacker.headers.getSetCookie()).toEqual([]);
      expect(await h.settingsStatus(victim)).toBe(200);
      expect(await sessionCount()).toBe(1);
    });

    it('refuses the session when the password was reset meanwhile', async () => {
      const { ran, DB } = await setUp(INSERT_SESSION, async (owner) => {
        expect((await resetPassword(owner, NEW_PASSWORD)).status).toBe(200);
      });

      const attacker = await harness({ ...flagEnv, DB }).post('/sign-in/email', CREDENTIALS);

      expect(ran).toHaveBeenCalledOnce();
      expect(attacker.status).toBe(401);
      expect(attacker.headers.get('set-auth-token')).toBeNull();
      expect(await sessionCount()).toBe(0);
    });

    it('ends a session opened between the clean-up and the new password', async () => {
      let attacker = '';
      const { ran, h, DB } = await setUp(UPDATE_PASSWORD, async (other) => {
        attacker = bearerOf(await other.post('/sign-in/email', CREDENTIALS));
      });

      expect((await resetPassword(harness({ ...flagEnv, DB }), NEW_PASSWORD)).status).toBe(200);

      expect(ran).toHaveBeenCalledOnce();
      expect(await h.settingsStatus(attacker)).toBe(401);
    });

    it('never hands out the token when the refused session cannot be removed', async () => {
      const { ran, DB } = await setUp(INSERT_SESSION, (owner) => resetPassword(owner, NEW_PASSWORD));
      const broken = breakD1(DB, /^delete from "auth_sessions"/i);

      const attacker = await harness({ ...flagEnv, DB: broken }).post('/sign-in/email', CREDENTIALS);

      expect(ran).toHaveBeenCalledOnce();
      expect(attacker.status).toBe(500);
      expect(attacker.headers.get('set-auth-token')).toBeNull();
    });
  });

  // Without required verification, signing up opens a session too.
  describe('while the attacker is signing up', () => {
    const INSERT_SESSION = /^insert into "auth_sessions"/i;

    /** Signs up as the attacker; `action` runs just before the session is stored. */
    async function signUpDuring(action: (owner: Harness) => Promise<unknown>) {
      const owner = harness();
      const ran = vi.fn(async () => void (await action(owner)));
      const DB = interleaveD1(env.DB, INSERT_SESSION, ran);
      return { owner, ran, DB };
    }

    const resetByOwner = async (owner: Harness) => {
      expect((await resetPassword(owner, NEW_PASSWORD)).status).toBe(200);
    };
    const removePassword = () =>
      db().delete(authAccounts).where(eq(authAccounts.providerId, 'credential'));

    it.each([
      ['reset', resetByOwner],
      ['removed', removePassword],
    ])('refuses the session when the password was %s meanwhile', async (_change, action) => {
      const { ran, DB } = await signUpDuring(action);

      const attacker = await harness({ DB }).signUp(EMAIL);

      expect(ran).toHaveBeenCalledOnce();
      expect(await db().select().from(authSessions)).toHaveLength(0);
      expect(attacker.status).toBe(422);
      expect(attacker.body?.code).toBe('USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL');
      expect(attacker.headers.get('set-auth-token')).toBeNull();
    });

    it('leaves the owner able to sign in with the new password', async () => {
      const { owner, DB } = await signUpDuring(resetByOwner);
      await harness({ DB }).signUp(EMAIL);

      expect((await owner.post('/sign-in/email', CREDENTIALS)).status).toBe(401);
      const signIn = await owner.post('/sign-in/email', { email: EMAIL, password: NEW_PASSWORD });
      expect(await owner.settingsStatus(bearerOf(signIn))).toBe(200);
    });

    it('never hands out the token when the refused session cannot be removed', async () => {
      const { ran, DB } = await signUpDuring(resetByOwner);
      const broken = breakD1(DB, /^delete from "auth_sessions"/i);

      const attacker = await harness({ DB: broken }).signUp(EMAIL);

      expect(ran).toHaveBeenCalledOnce();
      expect(attacker.status).toBe(500);
      expect(attacker.headers.get('set-auth-token')).toBeNull();
      expect(attacker.headers.getSetCookie()).toEqual([]);
    });
  });
});
