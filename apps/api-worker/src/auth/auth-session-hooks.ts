import { authAccounts, authSessions, type WriteBuddyD1Db } from '@writebuddy/db-d1';
import type { BetterAuthOptions } from 'better-auth';
import { APIError } from 'better-auth/api';
import { deleteSessionCookie } from 'better-auth/cookies';
import { hashPassword, verifyPassword } from 'better-auth/crypto';
import { and, eq } from 'drizzle-orm';
import { CREDENTIAL_PROVIDER } from './auth-account-hooks';

type SessionHooks = NonNullable<NonNullable<BetterAuthOptions['databaseHooks']>['session']>;

/**
 * Refuses the session of a password sign-in or sign-up whose password was
 * replaced or removed while it ran.
 *
 * A reset and a first Google link both delete every session, but a request that
 * checked or set the old password just before can store its session just after. Reading
 * the hash again once the session is stored closes that gap: either this read
 * sees the change, or the change comes later and its own clean-up removes the
 * session. `db` must read from the D1 primary.
 *
 * Holds the state of one request, so create it together with the auth instance.
 */
export function createPasswordSignInGuard(db: WriteBuddyD1Db) {
  // The hash a sign-in checked, or the one a sign-up created.
  let requestHash: string | null = null;

  const hooks: SessionHooks = {
    create: {
      // An error here fails the request before the token is handed out.
      after: async (session, ctx) => {
        const isSignUp = ctx?.path === '/sign-up/email';
        if (!isSignUp && ctx?.path !== '/sign-in/email') return;
        const [account] = await db
          .select({ password: authAccounts.password })
          .from(authAccounts)
          .where(
            and(
              eq(authAccounts.userId, session.userId),
              eq(authAccounts.providerId, CREDENTIAL_PROVIDER),
            ),
          );
        if (requestHash !== null && account?.password === requestHash) return;

        await db.delete(authSessions).where(eq(authSessions.id, session.id));
        if (isSignUp) {
          // Sign-up runs this hook after setting the cookie, so take the token back.
          deleteSessionCookie(ctx);
          // The same answer as for an email that was already registered.
          throw new APIError('UNPROCESSABLE_ENTITY', {
            code: 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL',
            message: 'User already exists. Use another email.',
          });
        }
        // The same answer as for a wrong password.
        throw new APIError('UNAUTHORIZED', {
          code: 'INVALID_EMAIL_OR_PASSWORD',
          message: 'Invalid email or password',
        });
      },
    },
  };

  return {
    hooks,
    hashPassword: async (password: string): Promise<string> => {
      requestHash = await hashPassword(password);
      return requestHash;
    },
    verifyPassword: (input: { hash: string; password: string }): Promise<boolean> => {
      requestHash = input.hash;
      return verifyPassword(input);
    },
  };
}
