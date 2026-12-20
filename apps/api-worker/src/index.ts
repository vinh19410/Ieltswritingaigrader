import { Hono } from 'hono';
import { d1ModeMiddleware } from './middleware/d1-mode';
import { errorHandler } from './middleware/error-handler';
import { createEmailLeadsRoutes } from './routes/public/email-leads';
import { createHealthVersionRoutes } from './routes/public/health-version';
import { createLeaderboardRoutes } from './routes/public/leaderboard';
import { createVocabularyRoutes } from './routes/public/vocabulary';
import { createWritingQuestionsRoutes } from './routes/public/writing-questions';
import type { AppEnv, WorkerDeps } from './types';

export function createApp(deps?: WorkerDeps): Hono<AppEnv> {
  const instance = new Hono<AppEnv>();

  instance.use('*', d1ModeMiddleware);

  instance.route('/', createHealthVersionRoutes());
  instance.route('/', createWritingQuestionsRoutes(deps));
  instance.route('/', createLeaderboardRoutes(deps));
  instance.route('/', createVocabularyRoutes());
  instance.route('/', createEmailLeadsRoutes(deps));

  instance.onError(errorHandler);

  return instance;
}

export const app = createApp();

export default app;
