import { Hono } from 'hono';
import {
  createFeedbackRequestSchema,
  type CreateFeedbackRequest,
  type FeedbackContext,
} from '@writebuddy/contracts';
import { feedback, toUtcIso24 } from '@writebuddy/db-d1';
import { createClerkAuthMiddleware } from '../../middleware/clerk-auth';
import type { AppEnv, WorkerDeps } from '../../types';
import { parseJsonBody, requireUserId } from './request-helpers';

function normalizeFeedbackContext(
  context: CreateFeedbackRequest['context'],
  allowContact: boolean,
): Record<string, unknown> {
  const out: FeedbackContext = {};
  if (context?.path) {
    const pathOnly = context.path.split(/[?#]/)[0]?.trim() ?? '';
    if (pathOnly) out.path = pathOnly.slice(0, 500);
  }
  if (context?.locale) out.locale = context.locale;
  if (context?.appVersion) out.appVersion = context.appVersion;
  if (context?.screen) out.screen = context.screen;
  if (context?.questionId) out.questionId = context.questionId;
  if (context?.submissionId) out.submissionId = context.submissionId;
  if (context?.fullTestSessionId) out.fullTestSessionId = context.fullTestSessionId;
  if (context?.task1QuestionId) out.task1QuestionId = context.task1QuestionId;
  if (context?.task2QuestionId) out.task2QuestionId = context.task2QuestionId;

  return {
    ...out,
    allowContact,
  };
}

export function createFeedbackRoutes(deps?: WorkerDeps): Hono<AppEnv> {
  const router = new Hono<AppEnv>();
  const auth = createClerkAuthMiddleware(deps);

  router.post('/feedback', auth, async (c) => {
    const userId = requireUserId(c);
    const body = await parseJsonBody(c);
    const parsed = createFeedbackRequestSchema.parse(body);

    const id = crypto.randomUUID();
    const now = deps?.now ? deps.now() : new Date();
    const normalized = normalizeFeedbackContext(parsed.context, parsed.allowContact ?? false);

    await c.get('db').insert(feedback).values({
      id,
      userId,
      type: parsed.type,
      status: 'pending',
      message: parsed.message,
      contextJson: JSON.stringify(normalized),
      createdAt: toUtcIso24(now),
      processedAt: null,
    });

    return c.json({ id }, 201);
  });

  return router;
}
