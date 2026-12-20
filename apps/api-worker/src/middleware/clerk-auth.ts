import { verifyToken } from '@clerk/backend';
import type { MiddlewareHandler } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { WorkerEnv } from '../env';
import type { AppEnv, ClerkTokenVerifier, WorkerDeps } from '../types';

export function extractBearerToken(authHeader: string | undefined): string | null {
  if (!authHeader?.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  return token.length > 0 ? token : null;
}

function parseAuthorizedParties(raw: string | undefined): string[] | undefined {
  if (!raw?.trim()) return undefined;
  const parties = raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  return parties.length > 0 ? parties : undefined;
}

export async function verifyClerkBearerToken(
  token: string,
  env: WorkerEnv,
  verifier?: ClerkTokenVerifier,
): Promise<string | null> {
  if (verifier) {
    const payload = await verifier(token, env);
    return typeof payload?.sub === 'string' && payload.sub.length > 0 ? payload.sub : null;
  }

  const secretKey = env.CLERK_SECRET_KEY?.trim();
  if (!secretKey) {
    console.error('[clerk-auth] CLERK_SECRET_KEY is not configured');
    throw new Error('CLERK_SECRET_KEY is not configured');
  }

  const authorizedParties = parseAuthorizedParties(env.CLERK_AUTHORIZED_PARTIES);
  const payload = await verifyToken(token, {
    secretKey,
    ...(authorizedParties ? { authorizedParties } : {}),
  });
  return typeof payload.sub === 'string' && payload.sub.length > 0 ? payload.sub : null;
}

export function createClerkAuthMiddleware(deps?: WorkerDeps): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const token = extractBearerToken(c.req.header('authorization'));
    if (!token) {
      throw new HTTPException(401, { message: 'Missing or invalid authorization header' });
    }

    let sub: string | null;
    try {
      sub = await verifyClerkBearerToken(token, c.env, deps?.verifyClerkToken);
    } catch {
      throw new HTTPException(401, { message: 'Invalid token' });
    }

    if (!sub) {
      throw new HTTPException(401, { message: 'Token missing subject claim' });
    }

    c.set('userId', sub);
    await next();
  };
}
