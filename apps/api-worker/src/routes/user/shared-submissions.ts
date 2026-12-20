import { Hono } from 'hono';
import {
  createShareCommentSchema,
  updateShareCommentSchema,
  updateSubmissionShareSchema,
} from '@writebuddy/contracts';
import { createClerkAuthMiddleware } from '../../middleware/clerk-auth';
import {
  createShareComment,
  deleteShareComment,
  listShareComments,
  updateShareComment,
} from '../../services/shared-comments-service';
import {
  getOwnerShareState,
  getSharedSubmission,
  setOwnerShareEnabled,
} from '../../services/shared-submissions-service';
import type { AppEnv, WorkerDeps } from '../../types';
import { parseIntQueryParam, parseJsonBody, requireUserId } from './request-helpers';

export function createSharedSubmissionsRoutes(deps?: WorkerDeps): Hono<AppEnv> {
  const router = new Hono<AppEnv>();
  const auth = createClerkAuthMiddleware(deps);

  router.get('/submissions/:submissionId/share', auth, async (c) => {
    const userId = requireUserId(c);
    const submissionId = c.req.param('submissionId');
    const state = await getOwnerShareState(c.get('db'), userId, submissionId);
    return c.json(state, 200);
  });

  router.put('/submissions/:submissionId/share', auth, async (c) => {
    const userId = requireUserId(c);
    const submissionId = c.req.param('submissionId');
    const body = await parseJsonBody(c);
    const parsed = updateSubmissionShareSchema.parse(body);
    const now = deps?.now ? deps.now() : new Date();
    const state = await setOwnerShareEnabled(
      c.get('db'),
      userId,
      submissionId,
      parsed.enabled,
      now,
    );
    return c.json(state, 200);
  });

  router.get('/shared-submissions/:shareToken', auth, async (c) => {
    const userId = requireUserId(c);
    const shareToken = c.req.param('shareToken');
    const shared = await getSharedSubmission(c.get('db'), shareToken, userId);
    return c.json(shared, 200);
  });

  router.get('/shared-submissions/:shareToken/comments', auth, async (c) => {
    const userId = requireUserId(c);
    const shareToken = c.req.param('shareToken');
    const page = parseIntQueryParam(c.req.query('page'), 1);
    const limit = parseIntQueryParam(c.req.query('limit'), 20);
    const comments = await listShareComments(c.get('db'), shareToken, userId, page, limit);
    return c.json(comments, 200);
  });

  router.post('/shared-submissions/:shareToken/comments', auth, async (c) => {
    const userId = requireUserId(c);
    const shareToken = c.req.param('shareToken');
    const body = await parseJsonBody(c);
    const parsed = createShareCommentSchema.parse(body);
    const comment = await createShareComment(
      c.get('db'),
      c.env,
      deps,
      shareToken,
      userId,
      parsed,
    );
    return c.json(comment, 201);
  });

  router.patch('/shared-submissions/:shareToken/comments/:commentId', auth, async (c) => {
    const userId = requireUserId(c);
    const shareToken = c.req.param('shareToken');
    const commentId = c.req.param('commentId');
    const body = await parseJsonBody(c);
    const parsed = updateShareCommentSchema.parse(body);
    const now = deps?.now ? deps.now() : new Date();
    const updated = await updateShareComment(
      c.get('db'),
      shareToken,
      userId,
      commentId,
      parsed,
      now,
    );
    return c.json(updated, 200);
  });

  router.delete('/shared-submissions/:shareToken/comments/:commentId', auth, async (c) => {
    const userId = requireUserId(c);
    const shareToken = c.req.param('shareToken');
    const commentId = c.req.param('commentId');
    await deleteShareComment(c.get('db'), shareToken, userId, commentId);
    return c.body(null, 204);
  });

  return router;
}
