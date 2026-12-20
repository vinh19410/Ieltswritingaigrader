import type { MiddlewareHandler } from 'hono';
import type { AppEnv, WorkerDeps } from '../types';
import { extractBearerToken, verifyClerkBearerToken } from './clerk-auth';

export function createOptionalAuthMiddleware(deps?: WorkerDeps): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    c.set('userId', null);
    const token = extractBearerToken(c.req.header('authorization'));
    if (token) {
      try {
        const sub = await verifyClerkBearerToken(token, c.env, deps?.verifyClerkToken);
        if (sub) {
          c.set('userId', sub);
        }
      } catch {
        // Ignore invalid token on optional-auth routes and continue anonymously
      }
    }
    await next();
  };
}
