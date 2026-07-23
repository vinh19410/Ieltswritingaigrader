/**
 * Parse ADMIN_USER_IDS CSV into a Set of Clerk user ids.
 * Empty / missing / whitespace-only tokens → empty set (fail-closed).
 */
export function parseAdminUserIds(value?: string | null): Set<string> {
  if (value == null || value.trim() === '') {
    return new Set();
  }

  const ids = value
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part.length > 0);

  return new Set(ids);
}
