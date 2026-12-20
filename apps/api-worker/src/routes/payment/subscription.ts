import { Hono } from 'hono';
import { z } from 'zod';
import { createClerkAuthMiddleware } from '../../middleware/clerk-auth';
import {
  cancelUserSubscription,
  getUserSubscription,
  getUserTransactions,
  toggleSubscriptionAutoRenew,
} from '../../services/subscription-service';
import type { AppEnv, WorkerDeps } from '../../types';
import { parseJsonBody, requireUserId } from '../user/request-helpers';

const patchSubscriptionSchema = z.object({
  autoRenew: z.boolean(),
});

export function createSubscriptionRoutes(deps?: WorkerDeps): Hono<AppEnv> {
  const router = new Hono<AppEnv>();
  const auth = createClerkAuthMiddleware(deps);
  const getNow = () => (deps?.now ? deps.now() : new Date());

  router.get('/subscription', auth, async (c) => {
    const userId = requireUserId(c);
    const subscription = await getUserSubscription(c.get('db'), userId, getNow());
    return c.json(subscription, 200);
  });

  router.patch('/subscription', auth, async (c) => {
    const userId = requireUserId(c);
    const raw = await parseJsonBody(c);
    const body = patchSubscriptionSchema.parse(raw);

    await toggleSubscriptionAutoRenew(c.get('db'), userId, body.autoRenew, getNow());
    return c.json({ success: true }, 200);
  });

  router.post('/subscription/cancel', auth, async (c) => {
    const userId = requireUserId(c);
    await cancelUserSubscription(c.get('db'), userId, getNow());
    return c.json({ success: true }, 200);
  });

  router.get('/subscription/transactions', auth, async (c) => {
    const userId = requireUserId(c);
    const txns = await getUserTransactions(c.get('db'), userId);
    return c.json(txns, 200);
  });

  return router;
}
