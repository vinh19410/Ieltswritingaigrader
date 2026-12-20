import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import {
  adminFeedbackListQuerySchema,
  adminFeedbackSetStatusSchema,
  adminUsersListQuerySchema,
  adminUserSubmissionsListQuerySchema,
  type AdminMeResponse,
} from '@writebuddy/contracts';
import { requireAdminRoles } from '../../middleware/admin-auth';
import { createClerkAuthMiddleware } from '../../middleware/clerk-auth';
import {
  listFeedbackForAdmin,
  setFeedbackStatusForAdmin,
} from '../../services/admin-feedback-service';
import { getAdminUsageStats } from '../../services/admin-usage-stats';
import {
  getAdminUser,
  getAdminUserSubmission,
  listAdminUsers,
  listAdminUserSubmissions,
} from '../../services/admin-users-service';
import type { AppEnv, WorkerDeps } from '../../types';
import { parseJsonBody } from '../user/request-helpers';

export function createAdminCoreRoutes(deps?: WorkerDeps): Hono<AppEnv> {
  const router = new Hono<AppEnv>();
  const auth = createClerkAuthMiddleware(deps);
  const adminOnly = requireAdminRoles('admin');
  const adminOrEditor = requireAdminRoles('admin', 'content-editor');

  router.get('/admin/me', auth, adminOrEditor, (c) => {
    const role = c.get('adminRole');
    if (!role) {
      throw new HTTPException(403, { message: 'Admin access required' });
    }
    const payload: AdminMeResponse = { ok: true, role };
    return c.json(payload);
  });

  router.get('/admin/feedback', auth, adminOnly, async (c) => {
    const query = adminFeedbackListQuerySchema.parse(c.req.query());
    const result = await listFeedbackForAdmin(c.get('db'), query.page, query.limit, query.status);
    return c.json(result);
  });

  router.patch('/admin/feedback/:id/status', auth, adminOnly, async (c) => {
    const body = adminFeedbackSetStatusSchema.parse(await parseJsonBody(c));
    const now = deps?.now ? deps.now() : new Date();
    const updated = await setFeedbackStatusForAdmin(c.get('db'), c.req.param('id'), body.status, now);
    return c.json(updated);
  });

  router.get('/admin/users', auth, adminOnly, async (c) => {
    const query = adminUsersListQuerySchema.parse(c.req.query());
    const result = await listAdminUsers(c.get('db'), c.env, query, deps);
    return c.json(result);
  });

  router.get('/admin/users/:userId', auth, adminOnly, async (c) => {
    const detail = await getAdminUser(c.get('db'), c.env, c.req.param('userId'), deps);
    return c.json(detail);
  });

  router.get('/admin/users/:userId/submissions', auth, adminOnly, async (c) => {
    const query = adminUserSubmissionsListQuerySchema.parse(c.req.query());
    const result = await listAdminUserSubmissions(
      c.get('db'),
      c.req.param('userId'),
      query.page,
      query.limit,
    );
    return c.json(result);
  });

  router.get('/admin/users/:userId/submissions/:submissionId', auth, adminOnly, async (c) => {
    const detail = await getAdminUserSubmission(
      c.get('db'),
      c.req.param('userId'),
      c.req.param('submissionId'),
    );
    return c.json(detail);
  });

  router.get('/admin/usage-stats', auth, adminOnly, async (c) => {
    const from = c.req.query('from');
    const to = c.req.query('to');
    const rawModel = c.req.query('model');

    if (from && Number.isNaN(Date.parse(from))) {
      throw new HTTPException(400, { message: 'Invalid "from" date format' });
    }
    if (to && Number.isNaN(Date.parse(to))) {
      throw new HTTPException(400, { message: 'Invalid "to" date format' });
    }

    const modelValues = c.req.queries('model');
    if (modelValues && modelValues.length > 1) {
      throw new HTTPException(400, { message: 'Invalid "model" filter' });
    }
    const modelFilter =
      typeof rawModel === 'string' && rawModel.trim().length > 0 ? rawModel.trim() : undefined;
    if (rawModel !== undefined && rawModel !== '' && modelFilter === undefined) {
      throw new HTTPException(400, { message: 'Invalid "model" filter' });
    }

    const stats = await getAdminUsageStats(c.get('db'), {
      from,
      to,
      model: modelFilter,
    });
    return c.json(stats);
  });

  return router;
}
