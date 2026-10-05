/**
 * Parse an env CSV of Clerk user ids into a Set.
 * Empty / missing / whitespace-only tokens → empty set (fail-closed).
 */
function parseCsvUserIds(value?: string | null): Set<string> {
  if (value == null || value.trim() === '') {
    return new Set();
  }

  const ids = value
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part.length > 0);

  return new Set(ids);
}

export function parseAdminUserIds(value?: string | null): Set<string> {
  return parseCsvUserIds(value);
}

export function parseContentEditorUserIds(value?: string | null): Set<string> {
  return parseCsvUserIds(value);
}
