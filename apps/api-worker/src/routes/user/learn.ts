import { Hono, type Context } from 'hono';
import {
  completeLearnLessonRequestSchema,
  learnLessonIdSchema,
  learnTaskIdSchema,
  setLearnReminderRequestSchema,
  submitLearnDraftRequestSchema,
} from '@writebuddy/contracts';
import { createAuthMiddleware } from '../../middleware/auth';
import { gradeLearnDraft } from '../../services/learn-draft-grading';
import { completeLearnLesson, getLearnModuleState } from '../../services/learn-progress-service';
import { cancelLearnReminder, setLearnReminder } from '../../services/learn-reminder-service';
import { buildRateLimitHeaders } from '../../services/quota-atomic';
import type { AppEnv, WorkerDeps } from '../../types';
import { parseJsonBody, requireUserId } from './request-helpers';

/** Lets the work finish after the learner closes the page. Requests made in tests have no context. */
function keepRunning(c: Context<AppEnv>, work: Promise<unknown>): void {
  const settled = work.catch(() => undefined);
  try {
    c.executionCtx.waitUntil(settled);
  } catch {
    // No execution context: the caller awaits the work anyway.
  }
}

export function createLearnRoutes(deps?: WorkerDeps): Hono<AppEnv> {
  const router = new Hono<AppEnv>();
  const auth = createAuthMiddleware(deps);
  const now = () => (deps?.now ? deps.now() : new Date());

  router.get('/learn/module-1', auth, async (c) =>
    c.json(await getLearnModuleState(c.get('db'), requireUserId(c), now()), 200));

  router.post('/learn/lessons/:lessonId/complete', auth, async (c) => {
    const userId = requireUserId(c);
    const lessonId = learnLessonIdSchema.parse(c.req.param('lessonId'));
    const data = completeLearnLessonRequestSchema.parse(await parseJsonBody(c));
    await completeLearnLesson(c.get('db'), userId, lessonId, data, now());
    return c.json(await getLearnModuleState(c.get('db'), userId, now()), 200);
  });

  router.post('/learn/tasks/:taskId/drafts', auth, async (c) => {
    const userId = requireUserId(c);
    const taskId = learnTaskIdSchema.parse(c.req.param('taskId'));
    const request = submitLearnDraftRequestSchema.parse(await parseJsonBody(c));

    const grading = gradeLearnDraft(c.get('db'), c.env, deps, userId, taskId, request);
    keepRunning(c, grading);
    const outcome = await grading;

    if (outcome.status !== 'grading' && outcome.quota) {
      const headers = buildRateLimitHeaders(outcome.quota.total, outcome.quota.remaining, outcome.quota.resetAt);
      for (const [name, value] of Object.entries(headers)) c.header(name, value);
    }
    if (outcome.status === 'quota_exceeded') {
      return c.json(
        {
          statusCode: 429,
          code: 'QUOTA_EXCEEDED',
          errorCode: 'QUOTA_EXCEEDED',
          resetAt: outcome.quota.resetAt,
          message: 'Daily grading limit reached',
          error: 'Too Many Requests',
        },
        429,
      );
    }
    // The first request is still being graded: the page waits for the draft to show up in the module.
    if (outcome.status === 'grading') return c.json({ status: 'grading' }, 202);
    return c.json(outcome.draft, 200);
  });

  router.put('/learn/reminder', auth, async (c) => {
    const userId = requireUserId(c);
    const { remindAt } = setLearnReminderRequestSchema.parse(await parseJsonBody(c));
    return c.json({ reminderAt: await setLearnReminder(c.get('db'), c.env, userId, remindAt, now()) }, 200);
  });

  router.delete('/learn/reminder', auth, async (c) => {
    await cancelLearnReminder(c.get('db'), requireUserId(c));
    return c.json({ reminderAt: null }, 200);
  });

  return router;
}
