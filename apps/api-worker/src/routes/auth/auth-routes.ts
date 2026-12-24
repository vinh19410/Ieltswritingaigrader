import { isAPIError } from 'better-auth/api';
import { Hono, type Context } from 'hono';
import { serialize } from 'hono/utils/cookie';
import { HTTPException } from 'hono/http-exception';
import { AUTH_BASE_PATH, createAuth } from '../../auth/create-auth';
import { resolveAuthConfig } from '../../auth/auth-env';
import type { AppEnv } from '../../types';

const NONCE_RE = /^[A-Za-z0-9_-]{22,64}$/;

/**
 * Better Auth counts a request in D1 before it knows whether the path exists,
 * so anything not used by the web app or by emailed links stops here.
 */
const PUBLIC_ENDPOINTS: Record<string, RegExp> = {
  GET: /^\/(?:get-session|ok|verify-email|callback\/google|reset-password\/[^/]+)$/,
  POST: /^\/(?:sign-up\/email|sign-in\/email|sign-out|update-user|request-password-reset|reset-password|one-time-token\/verify)$/,
};

function isPublicEndpoint(req: Request): boolean {
  // The raw path: Hono decodes `%65mail`, but the rate limit key would not.
  const path = new URL(req.url).pathname.slice(AUTH_BASE_PATH.length);
  return PUBLIC_ENDPOINTS[req.method]?.test(path) ?? false;
}

/** The nonce ties the browser tab that started Google sign-in to the one that finishes it. */
function requireNonce(c: Context<AppEnv>): string {
  const nonce = c.req.query('nonce') ?? '';
  if (!NONCE_RE.test(nonce)) throw new HTTPException(400, { message: 'Invalid nonce' });
  return nonce;
}

function redirectToWeb(webOrigin: string, suffix: string, setCookies: string[] = []): Response {
  const headers = new Headers({
    Location: `${webOrigin}/sso-callback${suffix}`,
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
  });
  for (const cookie of setCookies) headers.append('Set-Cookie', cookie);
  return new Response(null, { status: 302, headers });
}

/** Lets our own CORS and rate-limit header conventions apply to Better Auth responses. */
function normalizeAuthResponse(res: Response): Response {
  const headers = new Headers(res.headers);
  // Hono keeps an existing header over the one corsMiddleware sets, which would
  // hide every other exposed header from the web app.
  headers.delete('Access-Control-Expose-Headers');
  const retryAfter = headers.get('X-Retry-After');
  if (retryAfter) headers.set('Retry-After', retryAfter);
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

export function createAuthRoutes(): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  router.on(['GET', 'POST'], `${AUTH_BASE_PATH}/*`, async (c) => {
    if (!isPublicEndpoint(c.req.raw)) return c.notFound();
    return normalizeAuthResponse(await createAuth(c.env, c.req.url).handler(c.req.raw));
  });

  router.get('/auth/google/start', async (c) => {
    const nonce = requireNonce(c);
    const { baseUrl, webOrigin, google } = resolveAuthConfig(c.env, c.req.url);
    if (!google) throw new HTTPException(503, { message: 'Google sign-in is not configured' });

    const headers = new Headers({ 'Content-Type': 'application/json', Origin: webOrigin });
    const clientIp = c.req.header('cf-connecting-ip');
    if (clientIp) headers.set('cf-connecting-ip', clientIp);

    // Only `handler` applies the rate limit; `auth.api.signInSocial` skips it.
    const res = await createAuth(c.env, c.req.url).handler(
      new Request(`${baseUrl}${AUTH_BASE_PATH}/sign-in/social`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          provider: 'google',
          callbackURL: `${baseUrl}/auth/google/finish?nonce=${nonce}`,
          errorCallbackURL: `${webOrigin}/sso-callback`,
        }),
      }),
    );
    if (res.status === 429) return redirectToWeb(webOrigin, '?error=rate_limited');

    const body = res.ok ? ((await res.json()) as { url?: unknown }) : null;
    if (typeof body?.url !== 'string') {
      console.error(`[auth-google] Could not start sign-in (status=${res.status})`);
      return redirectToWeb(webOrigin, '?error=internal_server_error');
    }

    const redirect = new Headers({ Location: body.url, 'Cache-Control': 'no-store' });
    for (const cookie of res.headers.getSetCookie()) redirect.append('Set-Cookie', cookie);
    return new Response(null, { status: 302, headers: redirect });
  });

  router.get('/auth/google/finish', async (c) => {
    const nonce = requireNonce(c);
    const { webOrigin } = resolveAuthConfig(c.env, c.req.url);
    const auth = createAuth(c.env, c.req.url);

    let token: string;
    try {
      const generated = await auth.api.generateOneTimeToken({
        headers: new Headers({ cookie: c.req.header('cookie') ?? '' }),
      });
      token = generated.token;
    } catch (err) {
      if (isAPIError(err) && err.statusCode === 401) {
        return redirectToWeb(webOrigin, '?error=no_session');
      }
      console.error(
        '[auth-google] Could not finish sign-in:',
        err instanceof Error ? err.name : 'Error',
      );
      return redirectToWeb(webOrigin, '?error=internal_server_error');
    }

    // Drop the cookie only: signing out would revoke the session just handed to the web.
    const { name, attributes } = (await auth.$context).authCookies.sessionToken;
    const expired = serialize(name, '', {
      path: attributes.path,
      domain: attributes.domain,
      secure: attributes.secure,
      httpOnly: attributes.httpOnly,
      sameSite: attributes.sameSite,
      maxAge: 0,
    });
    return redirectToWeb(webOrigin, `#ott=${encodeURIComponent(token)}&nonce=${nonce}`, [expired]);
  });

  return router;
}
