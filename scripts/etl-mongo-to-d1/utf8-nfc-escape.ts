const UTC_ISO_24_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
const OBJECT_ID_HEX_RE = /^[0-9a-fA-F]{24}$/;

export function normalizeCleanText(value: string): string {
  return value.replace(/\0/g, '').normalize('NFC');
}

export function utf8ByteLength(value: string): number {
  return Buffer.byteLength(value, 'utf8');
}

export function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function unwrapDateValue(raw: unknown): Date | string | number {
  if (raw instanceof Date || typeof raw === 'string' || typeof raw === 'number') {
    return raw;
  }
  if (isPlainRecord(raw)) {
    if ('$date' in raw) return unwrapDateValue(raw.$date);
    if ('$numberLong' in raw && typeof raw.$numberLong === 'string') {
      const ms = Number(raw.$numberLong);
      if (Number.isFinite(ms)) return ms;
    }
    if ('$numberInt' in raw && typeof raw.$numberInt === 'string') {
      const ms = Number(raw.$numberInt);
      if (Number.isFinite(ms)) return ms;
    }
  }
  throw new RangeError(`Unsupported date value: ${JSON.stringify(raw)}`);
}

export function toUtcIso24Strict(value: unknown, fallbackIso?: string): string {
  if (value === undefined || value === null || value === '') {
    if (fallbackIso !== undefined) return toUtcIso24Strict(fallbackIso);
    throw new RangeError('Missing required UTC timestamp');
  }
  const raw = unwrapDateValue(value);
  const input = typeof raw === 'string' ? normalizeCleanText(raw).trim() : raw;
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) {
    throw new RangeError(`Invalid UTC timestamp: ${String(value)}`);
  }
  const iso = date.toISOString();
  if (!UTC_ISO_24_RE.test(iso)) {
    throw new RangeError(`Timestamp not 24-char UTC ISO: ${iso}`);
  }
  return iso;
}

export function extractObjectIdHex(rawId: unknown): string {
  let candidate: string | null = null;
  if (typeof rawId === 'string') {
    candidate = normalizeCleanText(rawId).trim();
  } else if (isPlainRecord(rawId)) {
    if (typeof rawId.$oid === 'string') {
      candidate = normalizeCleanText(rawId.$oid).trim();
    } else if (typeof rawId.toHexString === 'function') {
      candidate = normalizeCleanText(String((rawId as { toHexString: () => unknown }).toHexString())).trim();
    }
  }
  if (!candidate || !OBJECT_ID_HEX_RE.test(candidate)) {
    throw new RangeError(`Invalid 24-char hex ObjectId: ${JSON.stringify(rawId)}`);
  }
  return candidate.toLowerCase();
}

function unwrapExtendedJsonObject(obj: Record<string, unknown>): { matched: boolean; value: unknown } {
  const keys = Object.keys(obj);
  if (keys.length === 1) {
    const key = keys[0];
    if (key === '$oid' && typeof obj.$oid === 'string') {
      return { matched: true, value: normalizeCleanText(obj.$oid) };
    }
    if (key === '$date') {
      return { matched: true, value: toUtcIso24Strict(obj) };
    }
    if (key === '$numberInt' && typeof obj.$numberInt === 'string') {
      const parsed = Number.parseInt(obj.$numberInt, 10);
      if (!Number.isFinite(parsed)) throw new RangeError(`Invalid $numberInt: ${obj.$numberInt}`);
      return { matched: true, value: parsed };
    }
    if (key === '$numberLong' && typeof obj.$numberLong === 'string') {
      const parsed = Number(obj.$numberLong);
      return {
        matched: true,
        value: Number.isSafeInteger(parsed) ? parsed : normalizeCleanText(obj.$numberLong),
      };
    }
    if (key === '$numberDouble' && typeof obj.$numberDouble === 'string') {
      const parsed = Number(obj.$numberDouble);
      return { matched: true, value: Number.isFinite(parsed) ? parsed : null };
    }
  }
  if (typeof obj.toHexString === 'function') {
    return {
      matched: true,
      value: normalizeCleanText(String((obj as { toHexString: () => unknown }).toHexString())),
    };
  }
  return { matched: false, value: obj };
}

function convertJsonValue(value: unknown, mapText: (text: string) => string): unknown {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string') return mapText(value);
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (value instanceof Date) return toUtcIso24Strict(value);
  if (Array.isArray(value)) return value.map((item) => convertJsonValue(item, mapText));
  if (isPlainRecord(value)) {
    const unwrapped = unwrapExtendedJsonObject(value);
    if (unwrapped.matched) return unwrapped.value;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (v === undefined) continue;
      out[mapText(k)] = convertJsonValue(v, mapText);
    }
    return out;
  }
  return mapText(String(value));
}

export function sanitizeJsonValue(value: unknown): unknown {
  return convertJsonValue(value, normalizeCleanText);
}

/** Unwraps Extended JSON and dates like sanitizeJsonValue but keeps text byte-identical to the source. */
export function unwrapJsonValue(value: unknown): unknown {
  return convertJsonValue(value, (text) => text);
}

export function sqlEscape(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

export function sqlLiteral(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return 'NULL';
  if (typeof value === 'boolean') return value ? '1' : '0';
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      throw new RangeError(`Non-finite numeric SQL literal: ${String(value)}`);
    }
    return String(value);
  }
  return sqlEscape(normalizeCleanText(value));
}

export function canonicalizeJson(value: unknown): unknown {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map((item) => canonicalizeJson(item));
  const sorted: Record<string, unknown> = {};
  for (const key of Object.keys(value as Record<string, unknown>).sort()) {
    const entry = (value as Record<string, unknown>)[key];
    if (entry !== undefined) sorted[key] = canonicalizeJson(entry);
  }
  return sorted;
}

export function canonicalizeJsonString(raw: string | null): string | null {
  if (raw === null) return null;
  return JSON.stringify(canonicalizeJson(JSON.parse(raw)));
}
