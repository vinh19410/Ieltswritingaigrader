import { Hono } from 'hono';
import { createClerkAuthMiddleware } from '../../middleware/clerk-auth';
import { getQuotaForUser, resolveFreeDailyLimit } from '../../services/quota-atomic';
import type { AppEnv, WorkerDeps } from '../../types';
import { requireUserId } from './request-helpers';

export function createQuotaRoutes(deps?: WorkerDeps): Hono<AppEnv> {
  const router = new Hono<AppEnv>();
  const auth = createClerkAuthMiddleware(deps);

  router.get('/quota', auth, async (c) => {
    const userId = requireUserId(c);
    const now = deps?.now ? deps.now() : new Date();
    const freeLimit = resolveFreeDailyLimit(c.env);
    const quota = await getQuotaForUser(c.get('db'), userId, now, freeLimit);
    return c.json(quota, 200);
  });

  return router;
}
