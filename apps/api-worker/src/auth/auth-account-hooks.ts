import { authAccounts, authSessions, type WriteBuddyD1Db } from '@writebuddy/db-d1';
import type { BetterAuthOptions } from 'better-auth';
import { and, eq } from 'drizzle-orm';

type AccountHooks = NonNullable<NonNullable<BetterAuthOptions['databaseHooks']>['account']>;

export const CREDENTIAL_PROVIDER = 'credential';

export function createAccountHooks(db: WriteBuddyD1Db): AccountHooks {
  return {
    create: {
      /**
       * Anyone can register an email they do not own and wait for the owner to
       * join it with Google. So linking Google first removes the password and
       * every session that existed before.
       *
       * This must stay in `before`: an error here cancels the link. In `after`,
       * the Google row would already exist, the next sign-in would skip this
       * step, and the old password would keep working.
       */
      before: async (account) => {
        if (account.providerId !== CREDENTIAL_PROVIDER) {
          await db.batch([
            db
              .delete(authAccounts)
              .where(
                and(
                  eq(authAccounts.userId, account.userId),
                  eq(authAccounts.providerId, CREDENTIAL_PROVIDER),
                ),
              ),
            db.delete(authSessions).where(eq(authSessions.userId, account.userId)),
          ]);
        }
        // The app never calls Google APIs, so there is no reason to keep tokens.
        return {
          data: {
            ...account,
            accessToken: null,
            refreshToken: null,
            idToken: null,
            accessTokenExpiresAt: null,
            refreshTokenExpiresAt: null,
          },
        };
      },
    },
  };
}
