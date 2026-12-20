import { sql } from 'drizzle-orm';
import { Hono } from 'hono';
import type { AppEnv } from '../../types';

export function createHealthVersionRoutes(): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  router.get('/health', async (c) => {
    try {
      const row = await c.get('db').get<{ ok: number }>(sql`SELECT 1 AS ok`);
      if (row?.ok !== 1) {
        return c.json({ status: 'error', db: 'd1' }, 503);
      }
      return c.json({ status: 'ok', db: 'd1' }, 200);
    } catch (err) {
      console.error('D1 health probe failed:', err instanceof Error ? err.message : String(err));
      return c.json({ status: 'error', db: 'd1' }, 503);
    }
  });

  router.get('/version', (c) => {
    return c.json(
      {
        version: c.env.APP_VERSION || '0.0.0',
        gitSha: c.env.GIT_SHA || 'unknown',
        buildAt: c.env.BUILD_AT || 'unknown',
      },
      200,
    );
  });

  return router;
}
