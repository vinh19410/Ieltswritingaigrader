import type { BetterAuthOptions } from 'better-auth';

const MAX_DETAIL_LENGTH = 200;

/**
 * Drizzle errors carry the full query and its parameters (emails, session
 * tokens, password hashes) in `message`; the driver's own error is in `cause`.
 */
export function describeError(err: unknown): string {
  if (!(err instanceof Error)) return typeof err;
  const cause = err.cause instanceof Error ? describeError(err.cause) : null;
  if (/^Failed query/i.test(err.message)) return `${err.name}: ${cause ?? 'query failed'}`;
  const own = `${err.name}: ${err.message.slice(0, MAX_DETAIL_LENGTH)}`;
  return cause ? `${own} (cause: ${cause})` : own;
}

/** Logs Better Auth events without the raw argument objects. */
export const authLogger: NonNullable<BetterAuthOptions['logger']> = {
  level: 'warn',
  log: (level, message, ...args) => {
    const text = /^Failed query/i.test(String(message)) ? 'query failed' : String(message);
    const details = args.filter((arg) => arg instanceof Error).map(describeError);
    const line = ['[better-auth]', text.slice(0, MAX_DETAIL_LENGTH), ...details].join(' ');
    if (level === 'error') console.error(line);
    else console.warn(line);
  },
};
