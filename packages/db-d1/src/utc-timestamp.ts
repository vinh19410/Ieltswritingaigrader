const UTC_ISO_24_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

/**
 * Formats a Date, epoch ms, or ISO string into a canonical 24-char UTC ISO-8601
 * timestamp (`YYYY-MM-DDTHH:mm:ss.sssZ`) required by D1 STRICT CHECK constraints.
 */
export function toUtcIso24(input: Date | number | string = new Date()): string {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) {
    throw new RangeError(`Invalid timestamp input: ${String(input)}`);
  }
  const iso = date.toISOString();
  if (!UTC_ISO_24_RE.test(iso)) {
    throw new RangeError(`Timestamp out of 4-digit UTC year range: ${iso}`);
  }
  return iso;
}

/**
 * Asserts a string is an exact 24-character UTC ISO-8601 timestamp ending in `Z`
 * (rejects local offsets such as `+07:00`, truncated forms, or invalid calendar dates).
 */
export function assertUtcIso24(value: string, label = 'timestamp'): string {
  if (typeof value !== 'string' || !UTC_ISO_24_RE.test(value)) {
    throw new RangeError(`${label} must be 24-char UTC ISO-8601 ending in 'Z', got: ${String(value)}`);
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString() !== value) {
    throw new RangeError(`${label} is not a valid canonical UTC date: ${value}`);
  }
  return value;
}
