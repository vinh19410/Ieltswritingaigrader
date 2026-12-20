import type { Context, MiddlewareHandler } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import type { AppEnv, WorkerDeps } from '../types';
import { timingSafeEqualSha256, verifyCfAccessJwtWithJwks } from './cf-access-verifier';

export const INTERNAL_MAX_BODY_BYTES = 1_048_576;
const ACTOR_RE = /^[A-Za-z0-9._:@/-]{1,128}$/;

function stripCorsHeaders(response: Response | undefined): void {
  if (!response) return;
  const toDelete: string[] = [];
  response.headers.forEach((_value, key) => {
    if (key.toLowerCase().startsWith('access-control-')) {
      toDelete.push(key);
    }
  });
  for (const key of toDelete) {
    response.headers.delete(key);
  }
}

function jsonError(
  c: Context<AppEnv>,
  status: ContentfulStatusCode,
  message: string,
  error: string,
): Response {
  return c.json({ statusCode: status, message, error }, status);
}

async function verifyCfAccess(c: Context<AppEnv>, deps?: WorkerDeps): Promise<boolean> {
  const envClientId = c.env.CF_ACCESS_CLIENT_ID?.trim() ?? '';
  const envClientSecret = c.env.CF_ACCESS_CLIENT_SECRET?.trim() ?? '';
  if (envClientId.length > 0 || envClientSecret.length > 0) {
    if (envClientId.length === 0 || envClientSecret.length === 0) {
      return false;
    }
    const headerId = c.req.header('CF-Access-Client-Id') ?? '';
    const headerSecret = c.req.header('CF-Access-Client-Secret') ?? '';
    const [idOk, secretOk] = await Promise.all([
      timingSafeEqualSha256(headerId, envClientId),
      timingSafeEqualSha256(headerSecret, envClientSecret),
    ]);
    if (!idOk || !secretOk) return false;
  }

  const expectedAud = c.env.CF_ACCESS_AUD?.trim() ?? '';
  const teamDomain = c.env.CF_ACCESS_TEAM_DOMAIN?.trim() ?? '';
  if (expectedAud.length > 0 || teamDomain.length > 0) {
    if (expectedAud.length === 0 || teamDomain.length === 0) {
      return false;
    }
    const jwt = c.req.header('Cf-Access-Jwt-Assertion')?.trim() ?? '';
    if (jwt.length === 0) return false;
    const valid = deps?.verifyCfAccessJwt
      ? await deps.verifyCfAccessJwt(jwt, c.env).catch(() => false)
      : await verifyCfAccessJwtWithJwks(jwt, c.env, deps?.fetchFn, deps?.now);
    if (!valid) return false;
  }

  return true;
}

export const internalBodyLimitMiddleware: MiddlewareHandler<AppEnv> = bodyLimit({
  maxSize: INTERNAL_MAX_BODY_BYTES,
  onError: (c) => jsonError(c, 413, 'Request body exceeds 1 MiB limit', 'Payload Too Large'),
});

/**
 * Security & audit gate for all `/internal/*` endpoints:
 * 1. Zero CORS (OPTIONS -> 405, strips all Access-Control-* headers)
 * 2. Fail-closed Bearer token check (SHA-256 + timingSafeEqual)
 * 3. Optional Cloudflare Access service token & RS256 JWT verification
 * 4. Rate limit (60 rpm via INTERNAL_RATE_LIMITER)
 * 5. Required `x-actor` header validation
 * 6. D1 `first-primary` assertion
 * 7. Structured audit logging in `finally` (never logs secrets/tokens)
 */
export function createInternalAuthMiddleware(deps?: WorkerDeps): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const startMs = Date.now();
    try {
      if (c.req.method.toUpperCase() === 'OPTIONS') {
        c.res = jsonError(c, 405, 'CORS preflight is not allowed on internal endpoints', 'Method Not Allowed');
        return;
      }

      const configuredToken = c.env.INTERNAL_SERVICE_TOKEN?.trim() ?? '';
      const authHeader = c.req.header('Authorization') ?? '';
      const bearerValid =
        configuredToken.length > 0 &&
        (await timingSafeEqualSha256(authHeader, `Bearer ${configuredToken}`));
      if (!bearerValid) {
        c.res = jsonError(c, 401, 'Invalid or missing internal service token', 'Unauthorized');
        return;
      }

      if (!(await verifyCfAccess(c, deps))) {
        c.res = jsonError(c, 403, 'Cloudflare Access verification failed', 'Forbidden');
        return;
      }

      const limiter = deps?.internalRateLimiter ?? c.env.INTERNAL_RATE_LIMITER;
      if (!limiter) {
        c.res = jsonError(c, 503, 'Internal rate limiter is not configured', 'Service Unavailable');
        return;
      }
      const { success } = await limiter.limit({ key: 'internal-api' });
      if (!success) {
        c.res = jsonError(c, 429, 'Internal API rate limit exceeded', 'Too Many Requests');
        return;
      }

      const actor = c.req.header('x-actor')?.trim() ?? '';
      if (!ACTOR_RE.test(actor)) {
        c.res = jsonError(c, 400, 'Missing or invalid x-actor header', 'Bad Request');
        return;
      }
      c.set('internalActor', actor);

      if (c.get('d1Mode') !== 'first-primary') {
        c.res = jsonError(c, 500, 'Internal endpoints require first-primary D1 mode', 'Internal Server Error');
        return;
      }

      await next();
    } finally {
      stripCorsHeaders(c.res);
      console.info(
        JSON.stringify({
          event: 'internal_api.audit',
          actor: c.get('internalActor') ?? null,
          method: c.req.method,
          route: c.req.path,
          status: c.res?.status ?? 500,
          itemCount: c.get('internalItemCount') ?? null,
          durationMs: Math.max(0, Date.now() - startMs),
        }),
      );
    }
  };
}
