import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { getOrGenerateCollocations } from '../../services/collocation-surface';
import { getOrGenerateSampleEssay } from '../../services/sample-essay-surface';
import { getOrGenerateWritingGuide } from '../../services/writing-guide-surface';
import {
  findPublishedQuestionById,
  findPublishedQuestions,
} from '../../services/writing-questions-service';
import type { AppEnv, WorkerDeps } from '../../types';

function parseOptionalNumberQuery(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;
  const trimmed = value.trim();
  if (trimmed.length === 0) return undefined;
  return Number(trimmed);
}

function logSurfaceFailure(scope: string, error: unknown): void {
  const message = error instanceof Error ? error.message : String(error);
  const stack = error instanceof Error ? error.stack : undefined;
  const causes: string[] = [];
  let cause: unknown = error instanceof Error ? error.cause : undefined;
  while (cause !== undefined && cause !== null && causes.length < 5) {
    causes.push(cause instanceof Error ? `${cause.name}: ${cause.message}` : String(cause));
    cause = cause instanceof Error ? cause.cause : undefined;
  }
  console.error(
    `[${scope}] ${message}${causes.length > 0 ? ` | cause: ${causes.join(' <- ')}` : ''}`,
    ...(stack ? [stack] : []),
  );
}

export function createWritingQuestionsRoutes(deps?: WorkerDeps): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  router.get('/writing-questions', async (c) => {
    const task = c.req.query('task');
    const type = c.req.query('type');
    const limitParam = c.req.query('limit');
    const offsetParam = c.req.query('offset');

    try {
      const result = await findPublishedQuestions(c.get('db'), {
        task,
        type,
        limit: parseOptionalNumberQuery(limitParam),
        offset: parseOptionalNumberQuery(offsetParam),
      });
      return c.json(result, 200);
    } catch (error) {
      logSurfaceFailure('writing-questions', error);
      throw new HTTPException(503, { message: 'Service temporarily unavailable' });
    }
  });

  router.get('/writing-questions/:id', async (c) => {
    const id = c.req.param('id');
    try {
      const question = await findPublishedQuestionById(c.get('db'), id);
      if (!question) {
        throw new HTTPException(404, { message: 'Question not found' });
      }
      return c.json(question, 200);
    } catch (error) {
      if (error instanceof HTTPException) throw error;
      logSurfaceFailure(`writing-questions questionId=${id}`, error);
      throw new HTTPException(503, { message: 'Service temporarily unavailable' });
    }
  });

  router.get('/writing-questions/:id/writing-guide', async (c) => {
    const id = c.req.param('id');
    try {
      const guide = await getOrGenerateWritingGuide(c.get('db'), c.env, id, deps);
      if (!guide) {
        throw new HTTPException(404, { message: 'Question not found' });
      }
      return c.json(guide, 200);
    } catch (error) {
      if (error instanceof HTTPException) throw error;
      logSurfaceFailure(`writing-guide questionId=${id}`, error);
      throw new HTTPException(503, { message: 'Writing guide generation failed' });
    }
  });

  router.get('/writing-questions/:id/collocations', async (c) => {
    const id = c.req.param('id');
    try {
      const result = await getOrGenerateCollocations(c.get('db'), c.env, id, deps);
      if (!result) {
        throw new HTTPException(404, { message: 'Question not found' });
      }
      return c.json(result, 200);
    } catch (error) {
      if (error instanceof HTTPException) throw error;
      logSurfaceFailure(`collocations questionId=${id}`, error);
      throw new HTTPException(503, { message: 'Collocation generation failed' });
    }
  });

  router.get('/writing-questions/:id/sample-essay', async (c) => {
    const id = c.req.param('id');
    try {
      const sampleEssay = await getOrGenerateSampleEssay(c.get('db'), c.env, id, deps);
      if (!sampleEssay) {
        throw new HTTPException(404, { message: 'Question not found' });
      }
      return c.json(sampleEssay, 200);
    } catch (error) {
      if (error instanceof HTTPException) throw error;
      logSurfaceFailure(`sample-essay questionId=${id}`, error);
      throw new HTTPException(503, { message: 'Sample essay generation failed' });
    }
  });

  return router;
}
