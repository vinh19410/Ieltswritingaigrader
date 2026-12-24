import type { BetterAuthOptions } from 'better-auth';
import { APIError } from 'better-auth/api';
import type { WorkerEnv } from '../env';
import { buildNewUserMessage } from '../services/new-user-message';

export const USER_NAME_MAX_LENGTH = 100;
const FALLBACK_NAME = 'Learner';
const GOOGLE_AVATAR_HOST_SUFFIX = '.googleusercontent.com';

type UserHooks = NonNullable<NonNullable<BetterAuthOptions['databaseHooks']>['user']>;

/** Returns the trimmed name, or throws `INVALID_NAME` when empty or too long. */
export function requireValidName(raw: unknown): string {
  const name = typeof raw === 'string' ? raw.trim() : '';
  if (name.length === 0 || name.length > USER_NAME_MAX_LENGTH) {
    throw new APIError('BAD_REQUEST', {
      code: 'INVALID_NAME',
      message: `Name must be between 1 and ${USER_NAME_MAX_LENGTH} characters`,
    });
  }
  return name;
}

/** Keeps only Google-hosted https avatars; Better Auth itself accepts any string. */
export function keepGoogleAvatar(image: string | null | undefined): string | null {
  if (!image) return null;
  try {
    const url = new URL(image);
    return url.protocol === 'https:' && url.hostname.endsWith(GOOGLE_AVATAR_HOST_SUFFIX)
      ? url.href
      : null;
  } catch {
    return null;
  }
}

/**
 * Google may omit the name or send a long one; that must not block sign-in.
 * The fallback is neutral because names are public and an email is not.
 */
function deriveOAuthName(name: string): string {
  return name.trim().slice(0, USER_NAME_MAX_LENGTH).trim() || FALLBACK_NAME;
}

export function createUserHooks(env: WorkerEnv): UserHooks {
  return {
    create: {
      before: async (user, ctx) => {
        const isEmailSignUp = ctx?.path === '/sign-up/email';
        const name = isEmailSignUp ? user.name : deriveOAuthName(user.name ?? '');
        return {
          data: { ...user, name: requireValidName(name), image: keepGoogleAvatar(user.image) },
        };
      },
      // A lost notification must never fail a sign-up whose rows already exist.
      after: async (user) => {
        try {
          if (!env.EVENTS_QUEUE) return;
          await env.EVENTS_QUEUE.send({
            type: 'discord.welcome',
            content: buildNewUserMessage(user),
          });
        } catch (err) {
          console.warn(
            '[auth] Failed to enqueue discord.welcome:',
            err instanceof Error ? err.message : String(err),
          );
        }
      },
    },
    update: {
      // Better Auth always passes both keys, so test the value and not `in`.
      before: async (data) => {
        if (data.image !== undefined) {
          throw new APIError('BAD_REQUEST', {
            code: 'IMAGE_NOT_ALLOWED',
            message: 'Use the avatar upload endpoint to change the profile image',
          });
        }
        if (data.name === undefined) return;
        return { data: { ...data, name: requireValidName(data.name) } };
      },
    },
  };
}
