import type { MiddlewareHandler } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { AppEnv, WorkerDeps } from '../types';
import { extractBearerToken, verifyBearerToken } from './auth';

export function createOptionalAuthMiddleware(deps?: WorkerDeps): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    c.set('userId', null);
    const token = extractBearerToken(c.req.header('authorization'));
    if (token) {
      try {
        c.set('userId', await verifyBearerToken(token, c.env, c.req.url, deps?.verifyAuthToken));
      } catch (err) {
        // Optional-auth routes continue anonymously, but a real outage must be visible.
        if (!(err instanceof HTTPException && err.status === 401)) {
          console.error(
            '[optional-auth] Session lookup failed; continuing anonymously:',
            err instanceof Error ? err.message : String(err),
          );
        }
      }
    }
    await next();
  };
}
