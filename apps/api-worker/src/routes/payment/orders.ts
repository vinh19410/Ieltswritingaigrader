import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { z } from 'zod';
import { createClerkAuthMiddleware } from '../../middleware/clerk-auth';
import {
  cancelPaymentOrder,
  createPaymentOrder,
  getPaymentOrder,
} from '../../services/payment-service';
import type { AppEnv, WorkerDeps } from '../../types';
import { parseJsonBody, requireUserId } from '../user/request-helpers';

const createOrderSchema = z.object({
  tier: z.literal('premium'),
  period: z.enum(['monthly', 'yearly']),
});

const SSE_HEADERS: Record<string, string> = {
  'Content-Type': 'text/event-stream',
  'Cache-Control': 'no-cache',
};

export function createPaymentOrderRoutes(deps?: WorkerDeps): Hono<AppEnv> {
  const router = new Hono<AppEnv>();
  const auth = createClerkAuthMiddleware(deps);
  const getNow = () => (deps?.now ? deps.now() : new Date());

  router.post('/payment/orders', auth, async (c) => {
    const userId = requireUserId(c);
    const raw = await parseJsonBody(c);
    const body = createOrderSchema.parse(raw);

    const order = await createPaymentOrder(
      c.get('db'),
      c.env,
      userId,
      body.tier,
      body.period,
      getNow(),
    );
    return c.json(order, 201);
  });

  router.get('/payment/orders/:id', auth, async (c) => {
    const userId = requireUserId(c);
    const order = await getPaymentOrder(c.get('db'), userId, c.req.param('id'), getNow());
    return c.json(order, 200);
  });

  router.post('/payment/orders/:id/cancel', auth, async (c) => {
    const userId = requireUserId(c);
    await cancelPaymentOrder(c.get('db'), userId, c.req.param('id'));
    return c.json({ success: true }, 200);
  });

  router.get('/payment/orders/:id/stream', auth, async (c) => {
    const userId = requireUserId(c);
    const orderId = c.req.param('id');
    const order = await getPaymentOrder(c.get('db'), userId, orderId, getNow());

    if (order.status !== 'pending') {
      const event = order.status === 'completed' ? 'payment_confirmed' : order.status;
      return new Response(`data: ${JSON.stringify({ event })}\n\n`, {
        status: 200,
        headers: SSE_HEADERS,
      });
    }

    if (!c.env.PAYMENT_SESSION_DO) {
      throw new HTTPException(503, { message: 'Payment stream unavailable' });
    }

    const doId = c.env.PAYMENT_SESSION_DO.idFromName(orderId);
    const stub = c.env.PAYMENT_SESSION_DO.get(doId);
    return stub.fetch(new Request('https://payment-session.internal/stream', { method: 'GET' }));
  });

  return router;
}
