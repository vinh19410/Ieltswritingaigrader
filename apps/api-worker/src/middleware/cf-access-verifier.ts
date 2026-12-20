import type { WorkerEnv } from '../env';
import type { FetchFn } from '../types';

const TEAM_DOMAIN_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.cloudflareaccess\.com$/i;
const JWKS_CACHE_TTL_MS = 5 * 60 * 1000;
const JWKS_FETCH_TIMEOUT_MS = 5_000;

interface JwksKey extends JsonWebKey {
  kid?: string;
  alg?: string;
}

interface JwksResponse {
  keys?: JwksKey[];
}

interface CachedJwks {
  keys: JwksKey[];
  expiresAt: number;
}

const jwksCache = new Map<string, CachedJwks>();
const fetchFnJwksCache = new WeakMap<FetchFn, Map<string, CachedJwks>>();

function getJwksCacheMap(fetchFn: FetchFn | undefined): Map<string, CachedJwks> {
  if (!fetchFn) return jwksCache;
  let map = fetchFnJwksCache.get(fetchFn);
  if (!map) {
    map = new Map<string, CachedJwks>();
    fetchFnJwksCache.set(fetchFn, map);
  }
  return map;
}

/** Constant-time SHA-256 comparison matching `verifySepayApiKey` in sepay-helpers.ts. */
export async function timingSafeEqualSha256(
  received: string,
  expected: string,
): Promise<boolean> {
  const encoder = new TextEncoder();
  const [expectedDigest, receivedDigest] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(expected)),
    crypto.subtle.digest('SHA-256', encoder.encode(received)),
  ]);
  const subtle = crypto.subtle as SubtleCrypto & {
    timingSafeEqual(a: BufferSource, b: BufferSource): boolean;
  };
  return subtle.timingSafeEqual(expectedDigest, receivedDigest);
}

function decodeBase64UrlToBytes(input: string): Uint8Array<ArrayBuffer> | null {
  if (!input || !/^[A-Za-z0-9_-]+$/.test(input)) return null;
  const padded = input.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(input.length / 4) * 4, '=');
  try {
    const binary = atob(padded);
    const bytes = new Uint8Array(new ArrayBuffer(binary.length));
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

function decodeJwtJsonPart(segment: string): Record<string, unknown> | null {
  const bytes = decodeBase64UrlToBytes(segment);
  if (!bytes) return null;
  try {
    const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes));
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function matchesAudience(aud: unknown, expectedAud: string): boolean {
  if (typeof aud === 'string') return aud === expectedAud;
  if (Array.isArray(aud)) return aud.some((entry) => entry === expectedAud);
  return false;
}

function normalizeTeamDomain(raw: string | undefined): string | null {
  const trimmed = raw?.trim() ?? '';
  if (!trimmed) return null;
  const stripped = trimmed.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  return TEAM_DOMAIN_RE.test(stripped) ? stripped.toLowerCase() : null;
}

async function fetchJwksKeys(
  teamDomain: string,
  fetchFn: FetchFn | undefined,
  nowMs: number,
  bypassCache: boolean,
): Promise<{ keys: JwksKey[]; fromCache: boolean } | null> {
  const cacheMap = getJwksCacheMap(fetchFn);
  if (!bypassCache) {
    const cached = cacheMap.get(teamDomain);
    if (cached && cached.expiresAt > nowMs) return { keys: cached.keys, fromCache: true };
  }

  const impl = fetchFn ?? fetch;
  const response = await impl(`https://${teamDomain}/cdn-cgi/access/certs`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(JWKS_FETCH_TIMEOUT_MS),
  });
  if (!response.ok) return null;

  const data = (await response.json()) as JwksResponse;
  if (!Array.isArray(data?.keys) || data.keys.length === 0) return null;

  cacheMap.set(teamDomain, { keys: data.keys, expiresAt: nowMs + JWKS_CACHE_TTL_MS });
  return { keys: data.keys, fromCache: false };
}

/**
 * Verifies a Cloudflare Access JWT (`Cf-Access-Jwt-Assertion`) using RS256 against
 * `https://${CF_ACCESS_TEAM_DOMAIN}/cdn-cgi/access/certs` and checks `aud`, `iss`, `exp`.
 */
export async function verifyCfAccessJwtWithJwks(
  jwt: string,
  env: WorkerEnv,
  fetchFn?: FetchFn,
  nowFn?: () => Date,
): Promise<boolean> {
  const expectedAud = env.CF_ACCESS_AUD?.trim() ?? '';
  const teamDomain = normalizeTeamDomain(env.CF_ACCESS_TEAM_DOMAIN);
  if (!expectedAud || !teamDomain) return false;

  const parts = jwt.trim().split('.');
  if (parts.length !== 3) return false;
  const [headerPart, payloadPart, signaturePart] = parts;

  const header = decodeJwtJsonPart(headerPart);
  const payload = decodeJwtJsonPart(payloadPart);
  const sigBytes = decodeBase64UrlToBytes(signaturePart);
  if (!header || !payload || !sigBytes) return false;
  if (header.alg !== 'RS256') return false;

  const nowMs = (nowFn ? nowFn() : new Date()).getTime();
  const nowSec = Math.floor(nowMs / 1000);
  const expectedIss = `https://${teamDomain}`;
  const rawIss = typeof payload.iss === 'string' ? payload.iss.replace(/\/+$/, '').toLowerCase() : '';
  if (rawIss !== expectedIss) return false;
  if (!matchesAudience(payload.aud, expectedAud)) return false;
  if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp) || payload.exp <= nowSec) {
    return false;
  }
  if (
    payload.nbf !== undefined &&
    (typeof payload.nbf !== 'number' || !Number.isFinite(payload.nbf) || nowSec < payload.nbf)
  ) {
    return false;
  }

  const fetched = await fetchJwksKeys(teamDomain, fetchFn, nowMs, false).catch(() => null);
  if (!fetched) return false;

  const kid = typeof header.kid === 'string' ? header.kid : undefined;
  let candidates = kid ? fetched.keys.filter((k) => k.kid === kid) : fetched.keys;
  if (kid && candidates.length === 0 && fetched.fromCache) {
    const refreshed = await fetchJwksKeys(teamDomain, fetchFn, nowMs, true).catch(() => null);
    if (!refreshed) return false;
    candidates = refreshed.keys.filter((k) => k.kid === kid);
  }
  const signingInput = new TextEncoder().encode(`${headerPart}.${payloadPart}`);

  for (const jwk of candidates) {
    if (jwk.kty !== 'RSA') continue;
    try {
      const cryptoKey = await crypto.subtle.importKey(
        'jwk',
        jwk,
        { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
        false,
        ['verify'],
      );
      const valid = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', cryptoKey, sigBytes, signingInput);
      if (valid) return true;
    } catch {
      // Try next candidate key.
    }
  }

  return false;
}
