import { authAccounts, authSessions, type WriteBuddyD1Db } from '@writebuddy/db-d1';
import type { BetterAuthOptions } from 'better-auth';
import { APIError } from 'better-auth/api';
import { verifyPassword } from 'better-auth/crypto';
import { and, eq } from 'drizzle-orm';
import { CREDENTIAL_PROVIDER } from './auth-account-hooks';

type SessionHooks = NonNullable<NonNullable<BetterAuthOptions['databaseHooks']>['session']>;

/**
 * Refuses a password sign-in whose password was replaced or removed while it ran.
 *
 * A reset and a first Google link both delete every session, but a sign-in that
 * checked the old password just before can store its session just after. Reading
 * the hash again once the session is stored closes that gap: either this read
 * sees the change, or the change comes later and its own clean-up removes the
 * session. `db` must read from the D1 primary.
 *
 * Holds the state of one request, so create it together with the auth instance.
 */
export function createPasswordSignInGuard(db: WriteBuddyD1Db) {
  let checkedHash: string | null = null;

  const hooks: SessionHooks = {
    create: {
      // An error here fails the request before the token is handed out.
      after: async (session, ctx) => {
        if (ctx?.path !== '/sign-in/email') return;
        const [account] = await db
          .select({ password: authAccounts.password })
          .from(authAccounts)
          .where(
            and(
              eq(authAccounts.userId, session.userId),
              eq(authAccounts.providerId, CREDENTIAL_PROVIDER),
            ),
          );
        if (checkedHash !== null && account?.password === checkedHash) return;

        await db.delete(authSessions).where(eq(authSessions.id, session.id));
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
    verifyPassword: (input: { hash: string; password: string }): Promise<boolean> => {
      checkedHash = input.hash;
      return verifyPassword(input);
    },
  };
}
