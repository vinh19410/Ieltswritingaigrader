import {
  authAccounts,
  authSessions,
  authUsers,
  authVerifications,
  createD1Client,
  toUtcIso24,
} from '@writebuddy/db-d1';
import { sha256Hex } from '@writebuddy/domain/crypto';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { betterAuth } from 'better-auth/minimal';
import { bearer } from 'better-auth/plugins/bearer';
import { captcha } from 'better-auth/plugins/captcha';
import { oneTimeToken } from 'better-auth/plugins/one-time-token';
import { eq } from 'drizzle-orm';
import type { WorkerEnv } from '../env';
import type { AuthEmailQueueMessage } from '../queues/queue-types';
import { createAccountHooks } from './auth-account-hooks';
import { resolveAuthConfig } from './auth-env';
import { authLogger, describeError } from './auth-logger';
import { createRateLimitStore } from './auth-rate-limit-store';
import { createPasswordSignInGuard } from './auth-session-hooks';
import { createUserHooks, requireValidName } from './auth-user-hooks';

export const AUTH_BASE_PATH = '/api/auth';
const DISABLED_PATHS = ['/change-password', '/link-social', '/unlink-account'];
// Without required verification nobody needs these, and an open one would let an
// attacker mail the owner of an address they registered a link that confirms it.
const VERIFICATION_PATHS = ['/send-verification-email', '/verify-email'];
const EMAIL_LINK_TTL_SECONDS = 60 * 60;
const FIVE_MINUTES = 5 * 60;

/**
 * Requests allowed per IP in each fixed window, counted from the first request.
 * Sign-in and sign-up limits are high because a whole class can share one IP.
 * Password reset is low because every request costs one email.
 */
const RATE_LIMIT_RULES = {
  '/sign-in/email': { window: FIVE_MINUTES, max: 60 },
  '/sign-up/email': { window: 60 * 60, max: 60 },
  '/request-password-reset': { window: FIVE_MINUTES, max: 5 },
  '/sign-in/social': { window: FIVE_MINUTES, max: 60 },
  '/one-time-token/verify': { window: FIVE_MINUTES, max: 60 },
  '/get-session': false,
} as const;

/**
 * Builds Better Auth for one request: bindings exist only inside a request, and
 * sessions are always read from the D1 primary whatever mode the route uses.
 */
export function createAuth(env: WorkerEnv, reqUrl: string) {
  const config = resolveAuthConfig(env, reqUrl);
  const db = createD1Client(env.DB, 'first-primary');
  const passwordSignInGuard = createPasswordSignInGuard(db);

  const enqueueEmail = async (
    kind: AuthEmailQueueMessage['kind'],
    email: string,
    url: string,
  ) => {
    if (!env.EVENTS_QUEUE) throw new Error('EVENTS_QUEUE is not bound');
    await env.EVENTS_QUEUE.send({
      type: 'auth.email',
      kind,
      to: email,
      url,
      expiresAt: toUtcIso24(Date.now() + EMAIL_LINK_TTL_SECONDS * 1000),
      sendKey: sha256Hex(url),
    });
  };

  return betterAuth({
    appName: 'WriteBuddy',
    baseURL: config.baseUrl,
    basePath: AUTH_BASE_PATH,
    secret: config.secret,
    trustedOrigins: config.trustedOrigins,
    logger: authLogger,
    telemetry: { enabled: false },
    database: drizzleAdapter(db, {
      provider: 'sqlite',
      schema: { authUsers, authSessions, authAccounts, authVerifications },
    }),
    user: { modelName: 'authUsers' },
    session: { modelName: 'authSessions' },
    // Google tokens are never stored: not on creation (see the hook), not on later sign-ins.
    account: { modelName: 'authAccounts', updateAccountOnSignIn: false },
    verification: { modelName: 'authVerifications', storeIdentifier: 'hashed' },
    disabledPaths: config.requireEmailVerification
      ? DISABLED_PATHS
      : [...DISABLED_PATHS, ...VERIFICATION_PATHS],
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      password: {
        hash: passwordSignInGuard.hashPassword,
        verify: passwordSignInGuard.verifyPassword,
      },
      requireEmailVerification: config.requireEmailVerification,
      resetPasswordTokenExpiresIn: EMAIL_LINK_TTL_SECONDS,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: ({ user, url }) => enqueueEmail('reset', user.email, url),
      onPasswordReset: async ({ user }) => {
        try {
          await db.batch([
            // Better Auth revokes sessions before it stores the new password, so
            // the old one could still open a session in between.
            db.delete(authSessions).where(eq(authSessions.userId, user.id)),
            // Opening the emailed link proves mailbox ownership, which lets Google link later.
            db
              .update(authUsers)
              .set({ emailVerified: true, updatedAt: toUtcIso24() })
              .where(eq(authUsers.id, user.id)),
          ]);
        } catch (err) {
          // The password has already changed, so failing here would only mislead
          // the user. Another reset does both again.
          console.error('[auth] Could not finish the password reset clean-up:', describeError(err));
        }
      },
    },
    emailVerification: {
      sendOnSignUp: config.requireEmailVerification,
      expiresIn: EMAIL_LINK_TTL_SECONDS,
      ...(config.requireEmailVerification && {
        sendVerificationEmail: ({ user, url }: { user: { email: string }; url: string }) =>
          enqueueEmail('verify', user.email, withWebCallback(url, config.webOrigin)),
      }),
    },
    onAPIError: { errorURL: `${config.webOrigin}/sso-callback` },
    socialProviders: config.google ? { google: config.google } : {},
    rateLimit: {
      enabled: true,
      customStorage: createRateLimitStore(db),
      customRules: RATE_LIMIT_RULES,
    },
    advanced: {
      database: { generateId: 'uuid' },
      ipAddress: { ipAddressHeaders: ['cf-connecting-ip'] },
      // Better Auth turns both checks off by itself when it detects a test run.
      disableOriginCheck: false,
      disableCSRFCheck: false,
    },
    databaseHooks: {
      user: createUserHooks(env),
      account: createAccountHooks(db),
      session: passwordSignInGuard.hooks,
    },
    hooks: {
      // Both checks run before the email lookup, so the answer never depends on
      // whether the email is already registered.
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path === '/sign-up/email') requireValidName(ctx.body?.name);
        if (ctx.path === '/request-password-reset') {
          requireResetPage(ctx.body?.redirectTo, config.webOrigin);
        }
      }),
    },
    plugins: [
      bearer({ requireSignature: true }),
      oneTimeToken({ storeToken: 'hashed', expiresIn: 1, disableClientRequest: true }),
      ...(config.turnstileSecret
        ? [
            captcha({
              provider: 'cloudflare-turnstile',
              secretKey: config.turnstileSecret,
              endpoints: ['/sign-up/email', '/request-password-reset'],
            }),
          ]
        : []),
    ],
  });
}

/**
 * The emailed link carries the reset token to this address. Better Auth accepts
 * any path on any trusted origin; only our reset page may receive the token.
 */
function requireResetPage(redirectTo: unknown, webOrigin: string): void {
  if (redirectTo === `${webOrigin}/reset-password`) return;
  throw new APIError('FORBIDDEN', {
    code: 'INVALID_REDIRECT_URL',
    message: 'redirectTo must be the password reset page of the web app',
  });
}

/**
 * Without a `callbackURL`, Better Auth returns to `/` on the API host, which is
 * a JSON 404. Send those links to the web sign-in page instead.
 */
function withWebCallback(rawUrl: string, webOrigin: string): string {
  const url = new URL(rawUrl);
  const callback = url.searchParams.get('callbackURL');
  if (!callback || callback === '/') url.searchParams.set('callbackURL', `${webOrigin}/sign-in`);
  return url.href;
}
