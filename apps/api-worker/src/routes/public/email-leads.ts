import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import {
  emailLeadRequestSchema,
  upsertEmailLead,
} from '../../services/email-leads-service';
import type { AppEnv, WorkerDeps } from '../../types';

export function createEmailLeadsRoutes(deps?: WorkerDeps): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  router.post('/email-leads', async (c) => {
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      throw new HTTPException(400, { message: 'Invalid JSON request body' });
    }

    const { email, source } = emailLeadRequestSchema.parse(body);
    const now = deps?.now ? deps.now() : new Date();
    const result = await upsertEmailLead(c.get('db'), email, source, now);

    return c.json(result, 201);
  });

  return router;
}
