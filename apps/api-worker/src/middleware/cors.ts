import type { MiddlewareHandler } from 'hono';
import type { WorkerEnv } from '../env';
import type { AppEnv } from '../types';
import { isLoopbackHostname } from '../utils/local-dev';

const DEFAULT_LOOPBACK_ORIGINS = [
  'http://localhost:9000',
  'http://127.0.0.1:9000',
  'http://localhost:5173',
] as const;

const ALLOW_METHODS = 'GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS';
const ALLOW_HEADERS =
  'Authorization, Content-Type, Idempotency-Key, ngrok-skip-browser-warning, Accept, x-captcha-response';
const EXPOSE_HEADERS =
  'X-RateLimit-Remaining, X-RateLimit-Reset, X-RateLimit-Limit, X-WriteBuddy-Maintenance, Retry-After, set-auth-token';
const MAX_AGE = '600';

function parseOrigin(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '*') return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

export function resolveAllowedOrigins(
  env: Pick<WorkerEnv, 'CORS_ORIGIN' | 'WEB_APP_ORIGIN'>,
  reqUrl: string,
): string[] {
  const corsRaw = env.CORS_ORIGIN?.trim();
  if (corsRaw) {
    const origins: string[] = [];
    for (const entry of corsRaw.split(',')) {
      const origin = parseOrigin(entry);
      if (origin && !origins.includes(origin)) origins.push(origin);
    }
    return origins;
  }

  const webAppRaw = env.WEB_APP_ORIGIN?.trim();
  if (webAppRaw) {
    const origin = parseOrigin(webAppRaw);
    return origin ? [origin] : [];
  }

  try {
    if (isLoopbackHostname(new URL(reqUrl).hostname)) {
      return [...DEFAULT_LOOPBACK_ORIGINS];
    }
  } catch {
    // Malformed URL falls through to fail-closed empty list.
  }
  return [];
}

function appendVaryOrigin(headers: Headers): void {
  const existing = headers.get('Vary');
  if (!existing) {
    headers.set('Vary', 'Origin');
    return;
  }
  const tokens = existing
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
  if (!tokens.some((token) => token.toLowerCase() === 'origin')) {
    tokens.push('Origin');
  }
  headers.set('Vary', tokens.join(', '));
}

export const corsMiddleware: MiddlewareHandler<AppEnv> = async (c, next) => {
  const path = c.req.path;
  if (path === '/internal' || path.startsWith('/internal/')) {
    return next();
  }

  const allowedOrigins = resolveAllowedOrigins(c.env, c.req.url);
  const requestOrigin = parseOrigin(c.req.header('Origin') ?? '');
  const matchedOrigin =
    requestOrigin && allowedOrigins.includes(requestOrigin) ? requestOrigin : null;

  if (c.req.method === 'OPTIONS') {
    const headers = new Headers();
    headers.set('Vary', 'Origin, Access-Control-Request-Method, Access-Control-Request-Headers');
    if (matchedOrigin) {
      headers.set('Access-Control-Allow-Origin', matchedOrigin);
      headers.set('Access-Control-Allow-Credentials', 'true');
      headers.set('Access-Control-Allow-Methods', ALLOW_METHODS);
      headers.set('Access-Control-Allow-Headers', ALLOW_HEADERS);
      headers.set('Access-Control-Max-Age', MAX_AGE);
    }
    return new Response(null, { status: 204, headers });
  }

  await next();

  const headers = new Headers(c.res.headers);
  appendVaryOrigin(headers);
  if (matchedOrigin) {
    headers.set('Access-Control-Allow-Origin', matchedOrigin);
    headers.set('Access-Control-Allow-Credentials', 'true');
    headers.set('Access-Control-Expose-Headers', EXPOSE_HEADERS);
  }
  c.res = new Response(c.res.body, {
    status: c.res.status,
    statusText: c.res.statusText,
    headers,
  });
};
