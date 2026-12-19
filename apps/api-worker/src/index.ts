import { Hono } from 'hono';
import type { WorkerEnv } from './env';

export const app = new Hono<{ Bindings: WorkerEnv }>();

app.get('/health', async (c) => {
  try {
    const db =
      typeof (c.env.DB as D1Database & { withSession?: (m: string) => D1DatabaseSession }).withSession === 'function'
        ? c.env.DB.withSession('first-primary')
        : c.env.DB;
    const row = await db.prepare('SELECT 1 AS ok').first<{ ok: number }>();
    if (row?.ok !== 1) {
      return c.json({ status: 'error', db: 'd1' }, 503);
    }
    return c.json({ status: 'ok', db: 'd1' }, 200);
  } catch (err) {
    console.error('D1 health probe failed:', err instanceof Error ? err.message : String(err));
    return c.json({ status: 'error', db: 'd1' }, 503);
  }
});

app.get('/version', (c) => {
  return c.json(
    {
      version: c.env.APP_VERSION || '0.0.0',
      gitSha: c.env.GIT_SHA || 'unknown',
      buildAt: c.env.BUILD_AT || 'unknown',
    },
    200,
  );
});

app.onError((err, c) => {
  console.error('Unhandled worker error:', err instanceof Error ? err.message : String(err));
  return c.json(
    {
      error: 'INTERNAL_SERVER_ERROR',
      message: 'Internal server error',
    },
    500,
  );
});

export default app;
