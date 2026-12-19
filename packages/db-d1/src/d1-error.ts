import { DrizzleQueryError } from 'drizzle-orm';

function collectErrorMessages(err: unknown): string {
  const parts: string[] = [];
  const seen = new Set<unknown>();
  let current: unknown = err;

  while (current !== null && current !== undefined && !seen.has(current)) {
    seen.add(current);
    if (current instanceof DrizzleQueryError || current instanceof Error) {
      if (current.message) parts.push(current.message);
      current = (current as { cause?: unknown }).cause;
    } else if (typeof current === 'object') {
      const record = current as { message?: unknown; cause?: unknown };
      if (typeof record.message === 'string') parts.push(record.message);
      current = record.cause;
    } else {
      parts.push(String(current));
      break;
    }
  }

  return parts.join(' | ');
}

/**
 * Detects D1/SQLite unique constraint failures across both direct D1 errors and
 * Drizzle's `DrizzleQueryError` wrapper (where driver text lives on `err.cause`).
 * Prefer `.onConflictDoNothing().returning()` on idempotent write paths where possible.
 */
export function isD1UniqueConstraintError(err: unknown, columnHint?: string): boolean {
  const message = collectErrorMessages(err);
  const isUnique =
    message.includes('UNIQUE constraint failed') ||
    message.includes('SQLITE_CONSTRAINT_UNIQUE') ||
    message.includes('SQLITE_CONSTRAINT_PRIMARYKEY');

  if (!isUnique) return false;
  if (!columnHint) return true;
  return message.includes(columnHint);
}
