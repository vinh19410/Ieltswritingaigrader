import type { MiddlewareHandler } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { createAuth } from '../auth/create-auth';
import type { WorkerEnv } from '../env';
import type { AppEnv, AuthTokenVerifier, WorkerDeps } from '../types';

export function extractBearerToken(authHeader: string | undefined): string | null {
  if (!authHeader?.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  return token.length > 0 ? token : null;
}

async function verifyWithBetterAuth(
  token: string,
  env: WorkerEnv,
  reqUrl: string,
): Promise<{ sub: string } | null> {
  // Only the bearer token goes in, so a cookie can never sign in an app route.
  const session = await createAuth(env, reqUrl).api.getSession({
    headers: new Headers({ authorization: `Bearer ${token}` }),
  });
  return session ? { sub: session.user.id } : null;
}

/**
 * Resolves a bearer token to a user id. Throws 401 only for a token that is
 * really invalid; a D1 or configuration failure propagates and becomes a 500,
 * because the web signs people out on 401.
 */
export async function verifyBearerToken(
  token: string,
  env: WorkerEnv,
  reqUrl: string,
  verifier?: AuthTokenVerifier,
): Promise<string> {
  const payload = verifier
    ? await verifier(token, env)
    : await verifyWithBetterAuth(token, env, reqUrl);
  if (!payload) throw new HTTPException(401, { message: 'Invalid token' });
  if (!payload.sub) throw new HTTPException(401, { message: 'Token missing subject claim' });
  return payload.sub;
}

export function createAuthMiddleware(deps?: WorkerDeps): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const token = extractBearerToken(c.req.header('authorization'));
    if (!token) {
      throw new HTTPException(401, { message: 'Missing or invalid authorization header' });
    }
    c.set('userId', await verifyBearerToken(token, c.env, c.req.url, deps?.verifyAuthToken));
    await next();
  };
}
