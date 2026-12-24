import {
  authAccounts,
  authRateLimits,
  authSessions,
  authUsers,
  authVerifications,
  createD1Client,
  toUtcIso24,
} from '@writebuddy/db-d1';
import { sha256Hex } from '@writebuddy/domain/crypto';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { createAuthMiddleware } from 'better-auth/api';
import { betterAuth } from 'better-auth/minimal';
import { bearer } from 'better-auth/plugins/bearer';
import { captcha } from 'better-auth/plugins/captcha';
import { oneTimeToken } from 'better-auth/plugins/one-time-token';
import { eq } from 'drizzle-orm';
import type { WorkerEnv } from '../env';
import type { AuthEmailQueueMessage } from '../queues/queue-types';
import { resolveAuthConfig } from './auth-env';
import { authLogger } from './auth-logger';
import { createUserHooks, requireValidName } from './auth-user-hooks';

export const AUTH_BASE_PATH = '/api/auth';
const EMAIL_LINK_TTL_SECONDS = 60 * 60;
const FIVE_MINUTES = 5 * 60;

/**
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

  const enqueueEmail = async (
    kind: AuthEmailQueueMessage['kind'],
    user: { email: string; name: string },
    url: string,
  ) => {
    if (!env.EVENTS_QUEUE) throw new Error('EVENTS_QUEUE is not bound');
    await env.EVENTS_QUEUE.send({
      type: 'auth.email',
      kind,
      to: user.email,
      name: user.name,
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
      schema: { authUsers, authSessions, authAccounts, authVerifications, authRateLimits },
    }),
    user: { modelName: 'authUsers' },
    session: { modelName: 'authSessions' },
    account: { modelName: 'authAccounts', encryptOAuthTokens: true },
    verification: { modelName: 'authVerifications', storeIdentifier: 'hashed' },
    disabledPaths: ['/change-password', '/link-social', '/unlink-account'],
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      requireEmailVerification: config.requireEmailVerification,
      resetPasswordTokenExpiresIn: EMAIL_LINK_TTL_SECONDS,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: ({ user, url }) => enqueueEmail('reset', user, url),
      // Opening the emailed link proves mailbox ownership, which lets Google link later.
      onPasswordReset: async ({ user }) => {
        await db
          .update(authUsers)
          .set({ emailVerified: true, updatedAt: toUtcIso24() })
          .where(eq(authUsers.id, user.id));
      },
    },
    emailVerification: {
      sendOnSignUp: config.requireEmailVerification,
      expiresIn: EMAIL_LINK_TTL_SECONDS,
      sendVerificationEmail: ({ user, url }) =>
        enqueueEmail('verify', user, withWebCallback(url, config.webOrigin)),
    },
    onAPIError: { errorURL: `${config.webOrigin}/sso-callback` },
    socialProviders: config.google ? { google: config.google } : {},
    rateLimit: {
      enabled: true,
      storage: 'database',
      modelName: 'authRateLimits',
      customRules: RATE_LIMIT_RULES,
    },
    advanced: {
      database: { generateId: 'uuid' },
      ipAddress: { ipAddressHeaders: ['cf-connecting-ip'] },
      // Better Auth turns both checks off by itself when it detects a test run.
      disableOriginCheck: false,
      disableCSRFCheck: false,
    },
    databaseHooks: { user: createUserHooks(env) },
    hooks: {
      // Reject a bad name before the email lookup, so the answer never depends
      // on whether the email is already registered.
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path === '/sign-up/email') requireValidName(ctx.body?.name);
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
 * Without a `callbackURL`, Better Auth returns to `/` on the API host, which is
 * a JSON 404. Send those links to the web sign-in page instead.
 */
function withWebCallback(rawUrl: string, webOrigin: string): string {
  const url = new URL(rawUrl);
  const callback = url.searchParams.get('callbackURL');
  if (!callback || callback === '/') url.searchParams.set('callbackURL', `${webOrigin}/sign-in`);
  return url.href;
}
