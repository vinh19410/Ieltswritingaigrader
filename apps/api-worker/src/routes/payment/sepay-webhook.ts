import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { sepayWebhookSchema } from '@writebuddy/domain/shared';
import { processSepayWebhook } from '../../services/payment-state-machine';
import { verifySepayApiKey } from '../../services/sepay-helpers';
import type { AppEnv, WorkerDeps } from '../../types';
import { parseJsonBody } from '../user/request-helpers';

export function createSepayWebhookRoutes(deps?: WorkerDeps): Hono<AppEnv> {
  const router = new Hono<AppEnv>();
  const getNow = () => (deps?.now ? deps.now() : new Date());

  router.post('/payment/webhook/sepay', async (c) => {
    const validKey = await verifySepayApiKey(
      c.req.header('authorization'),
      c.env.SEPAY_WEBHOOK_KEY,
    );
    if (!validKey) {
      throw new HTTPException(401, { message: 'Unauthorized' });
    }

    const rawBody = await parseJsonBody(c);
    const parsed = sepayWebhookSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new HTTPException(400, { message: 'Invalid payload' });
    }

    const result = await processSepayWebhook(c.get('db'), c.env, parsed.data, getNow());
    return c.json(result, 200);
  });

  return router;
}
