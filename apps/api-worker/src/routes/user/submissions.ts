import { Hono } from 'hono';
import { createClerkAuthMiddleware } from '../../middleware/clerk-auth';
import {
  getSubmissionForUser,
  listSubmissionsForUser,
} from '../../services/submission-queries';
import type { AppEnv, WorkerDeps } from '../../types';
import { parseIntQueryParam, requireUserId } from './request-helpers';

export function createSubmissionsRoutes(deps?: WorkerDeps): Hono<AppEnv> {
  const router = new Hono<AppEnv>();
  const auth = createClerkAuthMiddleware(deps);

  router.get('/submissions', auth, async (c) => {
    const userId = requireUserId(c);
    const page = parseIntQueryParam(c.req.query('page'), 1);
    const limit = parseIntQueryParam(c.req.query('limit'), 10);
    const result = await listSubmissionsForUser(c.get('db'), userId, page, limit);
    return c.json(result, 200);
  });

  router.get('/submissions/question/:questionId', auth, async (c) => {
    const userId = requireUserId(c);
    const questionId = c.req.param('questionId');
    const page = parseIntQueryParam(c.req.query('page'), 1);
    const limit = parseIntQueryParam(c.req.query('limit'), 10);
    const result = await listSubmissionsForUser(c.get('db'), userId, page, limit, questionId);
    return c.json(result, 200);
  });

  router.get('/submissions/:id', auth, async (c) => {
    const userId = requireUserId(c);
    const id = c.req.param('id');
    const detail = await getSubmissionForUser(c.get('db'), userId, id);
    return c.json(detail, 200);
  });

  return router;
}
