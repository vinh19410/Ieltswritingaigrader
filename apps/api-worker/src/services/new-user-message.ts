const NEW_USER_FIELD_MAX_LENGTH = 64;
const NEW_USER_MESSAGE_MAX_LENGTH = 1900;
const UNKNOWN_FIELD = 'khong ro';

export interface NewUserSummary {
  id: string;
  email: string;
  name: string;
  createdAt: Date;
}

export function sanitizeNewUserField(value: string | null | undefined): string {
  if (!value) return '';
  return value
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/`/g, "'")
    .trim()
    .slice(0, NEW_USER_FIELD_MAX_LENGTH);
}

export function buildNewUserMessage(user: NewUserSummary): string {
  const created = Number.isNaN(user.createdAt.getTime())
    ? UNKNOWN_FIELD
    : user.createdAt.toISOString();
  return [
    '[NEW USER] WriteBuddy co nguoi dung moi dang ky',
    `Email: \`${sanitizeNewUserField(user.email) || UNKNOWN_FIELD}\``,
    `Name: \`${sanitizeNewUserField(user.name) || UNKNOWN_FIELD}\``,
    `User ID: \`${sanitizeNewUserField(user.id) || UNKNOWN_FIELD}\``,
    `Created: ${created}`,
  ]
    .join('\n')
    .slice(0, NEW_USER_MESSAGE_MAX_LENGTH);
}
