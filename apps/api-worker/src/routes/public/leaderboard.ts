import { Hono } from 'hono';
import { leaderboardQuerySchema, leaderboardResponseSchema } from '@writebuddy/contracts';
import { createOptionalAuthMiddleware } from '../../middleware/optional-auth';
import {
  buildLeaderboardCacheKey,
  getCachedLeaderboard,
  setCachedLeaderboard,
} from '../../services/leaderboard-cache';
import {
  queryCurrentUserRank,
  queryLeaderboardPage,
} from '../../services/leaderboard-sql';
import type { AppEnv, WorkerDeps } from '../../types';

export function createLeaderboardRoutes(deps?: WorkerDeps): Hono<AppEnv> {
  const router = new Hono<AppEnv>();
  const optionalAuth = createOptionalAuthMiddleware(deps);

  router.get('/leaderboard', optionalAuth, async (c) => {
    const parsed = leaderboardQuerySchema.safeParse(c.req.query());
    if (!parsed.success) {
      return c.json({ entries: [], currentUser: null, total: 0 }, 200);
    }

    const query = parsed.data;
    const db = c.get('db');
    const userId = c.get('userId');
    const now = deps?.now ? deps.now() : new Date();
    const cacheKey = buildLeaderboardCacheKey(query);

    let publicPage = await getCachedLeaderboard(c.env.LEADERBOARD_KV, cacheKey);
    if (!publicPage) {
      publicPage = await queryLeaderboardPage(db, query, now);
      await setCachedLeaderboard(c.env.LEADERBOARD_KV, cacheKey, publicPage);
    }

    const currentUser = userId ? await queryCurrentUserRank(db, query, userId, now) : null;

    const payload = leaderboardResponseSchema.parse({
      entries: publicPage.entries,
      currentUser,
      total: publicPage.total,
    });
    return c.json(payload, 200);
  });

  return router;
}
