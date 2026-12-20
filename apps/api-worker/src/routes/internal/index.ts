import { Hono } from 'hono';
import {
  createInternalAuthMiddleware,
  internalBodyLimitMiddleware,
} from '../../middleware/internal-auth';
import type { AppEnv, WorkerDeps } from '../../types';
import { createInternalCrawlRunsRoutes } from './crawl-runs';
import { createInternalQuestionSurfacesRoutes } from './question-surfaces';
import { createInternalUploadsPresignRoutes } from './uploads-presign';
import { createInternalWritingQuestionsBatchRoutes } from './writing-questions-batch';
import { createInternalWritingQuestionsQueryRoutes } from './writing-questions-query';

export function createInternalRoutes(deps?: WorkerDeps): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  router.use('*', createInternalAuthMiddleware(deps));
  router.use('*', internalBodyLimitMiddleware);

  router.route('/', createInternalWritingQuestionsBatchRoutes(deps));
  router.route('/', createInternalWritingQuestionsQueryRoutes());
  router.route('/', createInternalCrawlRunsRoutes(deps));
  router.route('/', createInternalUploadsPresignRoutes(deps));
  router.route('/', createInternalQuestionSurfacesRoutes(deps));

  return router;
}
