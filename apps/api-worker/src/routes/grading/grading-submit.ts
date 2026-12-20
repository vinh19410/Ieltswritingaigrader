import { and, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import {
  fileGradingPresignedRequestSchema,
  fullTestGradingRequestSchema,
  gradingRequestSchema,
} from '@writebuddy/contracts';
import { essays } from '@writebuddy/db-d1';
import { assertOwnedUploadKey } from '../../extraction/openai-file-bridge';
import { createClerkAuthMiddleware } from '../../middleware/clerk-auth';
import type { AppEnv, WorkerDeps } from '../../types';
import { parseJsonBody, requireUserId } from '../user/request-helpers';
import { enqueueGradingJob } from './grading-enqueue';

export function createGradingSubmitRoutes(deps?: WorkerDeps): Hono<AppEnv> {
  const router = new Hono<AppEnv>();
  const auth = createClerkAuthMiddleware(deps);

  router.post('/grading', auth, async (c) => {
    const userId = requireUserId(c);
    const parsed = gradingRequestSchema.parse(await parseJsonBody(c));
    return enqueueGradingJob(c, {
      userId,
      kind: 'single',
      quotaCost: 1,
      buildParams: (jobId) => ({ jobId, userId, kind: 'single', essay: parsed.essay }),
      deps,
    });
  });

  router.post('/grading/from-file', auth, async (c) => {
    const userId = requireUserId(c);
    const parsed = fileGradingPresignedRequestSchema.parse(await parseJsonBody(c));
    const safeKey = assertOwnedUploadKey(parsed.r2UploadKey, userId);
    return enqueueGradingJob(c, {
      userId,
      kind: 'from_file',
      quotaCost: 1,
      r2UploadKey: safeKey,
      buildParams: (jobId) => ({
        jobId,
        userId,
        kind: 'from_file',
        r2UploadKey: safeKey,
        fileMeta: { ...parsed, r2UploadKey: safeKey },
      }),
      deps,
    });
  });

  router.post('/grading/full-test', auth, async (c) => {
    const userId = requireUserId(c);
    const parsed = fullTestGradingRequestSchema.parse(await parseJsonBody(c));
    const quotaCost =
      (parsed.essays.task1.content.trim().length > 0 ? 1 : 0)
      + (parsed.essays.task2.content.trim().length > 0 ? 1 : 0);

    return enqueueGradingJob(c, {
      userId,
      kind: 'full_test',
      quotaCost,
      buildParams: (jobId) => ({
        jobId,
        userId,
        kind: 'full_test',
        fullTest: parsed.essays,
      }),
      deps,
    });
  });

  router.post('/grading/:submissionId/rewrite', auth, async (c) => {
    const userId = requireUserId(c);
    const submissionId = c.req.param('submissionId');
    const owned = await c
      .get('db')
      .select({ id: essays.id })
      .from(essays)
      .where(and(eq(essays.id, submissionId), eq(essays.userId, userId)))
      .limit(1);

    if (!owned[0]) {
      throw new HTTPException(404, { message: 'Submission not found' });
    }

    return enqueueGradingJob(c, {
      userId,
      kind: 'rewrite',
      quotaCost: 0,
      buildParams: (jobId) => ({
        jobId,
        userId,
        kind: 'rewrite',
        rewriteSubmissionId: submissionId,
      }),
      deps,
    });
  });

  return router;
}
