import { Hono } from 'hono';
import { updateUserSettingsRequestSchema } from '@writebuddy/contracts';
import { createClerkAuthMiddleware } from '../../middleware/clerk-auth';
import { getUserSettings, updateUserSettings } from '../../services/user-settings-service';
import type { AppEnv, WorkerDeps } from '../../types';
import { parseJsonBody, requireUserId } from './request-helpers';

export function createUserSettingsRoutes(deps?: WorkerDeps): Hono<AppEnv> {
  const router = new Hono<AppEnv>();
  const auth = createClerkAuthMiddleware(deps);

  router.get('/user-settings', auth, async (c) => {
    const userId = requireUserId(c);
    const settings = await getUserSettings(c.get('db'), userId);
    return c.json(settings, 200);
  });

  router.patch('/user-settings', auth, async (c) => {
    const userId = requireUserId(c);
    const body = await parseJsonBody(c);
    const parsed = updateUserSettingsRequestSchema.parse(body);
    const now = deps?.now ? deps.now() : new Date();
    const updated = await updateUserSettings(c.get('db'), userId, parsed, now);
    return c.json(updated, 200);
  });

  return router;
}
