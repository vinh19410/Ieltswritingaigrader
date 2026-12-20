import { Hono } from 'hono';
import {
  completeOnboardingRequestSchema,
  entryTestRequestSchema,
} from '@writebuddy/contracts';
import { createClerkAuthMiddleware } from '../../middleware/clerk-auth';
import {
  completeOnboarding,
  getOnboardingStatus,
  gradeEntryTest,
  skipOnboarding,
} from '../../services/onboarding-service';
import type { AppEnv, WorkerDeps } from '../../types';
import { parseJsonBody, requireUserId } from './request-helpers';

export function createOnboardingRoutes(deps?: WorkerDeps): Hono<AppEnv> {
  const router = new Hono<AppEnv>();
  const auth = createClerkAuthMiddleware(deps);

  router.get('/onboarding/status', auth, async (c) => {
    const userId = requireUserId(c);
    const status = await getOnboardingStatus(c.get('db'), userId);
    return c.json(status, 200);
  });

  router.post('/onboarding/complete', auth, async (c) => {
    const userId = requireUserId(c);
    const body = await parseJsonBody(c);
    const parsed = completeOnboardingRequestSchema.parse(body);
    const now = deps?.now ? deps.now() : new Date();
    await completeOnboarding(c.get('db'), userId, parsed, now);
    return c.json({ success: true }, 200);
  });

  router.post('/onboarding/skip', auth, async (c) => {
    const userId = requireUserId(c);
    const now = deps?.now ? deps.now() : new Date();
    await skipOnboarding(c.get('db'), userId, now);
    return c.json({ success: true }, 200);
  });

  router.post('/onboarding/entry-test', auth, async (c) => {
    const userId = requireUserId(c);
    const body = await parseJsonBody(c);
    const parsed = entryTestRequestSchema.parse(body);
    const result = await gradeEntryTest(c.get('db'), c.env, deps, parsed.content, userId);
    return c.json(result, 200);
  });

  return router;
}
