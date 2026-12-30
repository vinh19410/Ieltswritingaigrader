import { Hono } from 'hono';
import type { WorkerEnv } from './env';
import { corsMiddleware } from './middleware/cors';
import { d1ModeMiddleware } from './middleware/d1-mode';
import { errorHandler, notFoundHandler } from './middleware/error-handler';
import { handleEventsQueueBatch } from './queues/events-consumer';
import type { EventsQueueMessage } from './queues/queue-types';
import { createAuthRoutes } from './routes/auth/auth-routes';
import { createGradingJobRoutes } from './routes/grading/grading-jobs';
import { createGradingSubmitRoutes } from './routes/grading/grading-submit';
import { createAdminCoreRoutes } from './routes/admin/admin-core';
import { createAdminLearningContentRoutes } from './routes/admin/admin-learning-content';
import { createAdminWritingQuestionsRoutes } from './routes/admin/admin-writing-questions';
import { createInternalRoutes } from './routes/internal';
import { createPaymentOrderRoutes } from './routes/payment/orders';
import { createSepayWebhookRoutes } from './routes/payment/sepay-webhook';
import { createSubscriptionRoutes } from './routes/payment/subscription';
import { createEmailLeadsRoutes } from './routes/public/email-leads';
import { createHealthVersionRoutes } from './routes/public/health-version';
import { createLeaderboardRoutes } from './routes/public/leaderboard';
import { createLocalMediaRoutes } from './routes/public/local-media';
import { createVocabularyRoutes } from './routes/public/vocabulary';
import { createWritingQuestionsRoutes } from './routes/public/writing-questions';
import { createUploadPresignRoutes } from './routes/uploads/presign';
import { createAvatarRoutes } from './routes/user/avatar';
import { createFeedbackRoutes } from './routes/user/feedback';
import { createLearnRoutes } from './routes/user/learn';
import { createOnboardingRoutes } from './routes/user/onboarding';
import { createQuotaRoutes } from './routes/user/quota';
import { createSharedSubmissionsRoutes } from './routes/user/shared-submissions';
import { createSubmissionsRoutes } from './routes/user/submissions';
import { createTelemetryRoutes } from './routes/user/telemetry';
import { createTrackingRoutes } from './routes/user/tracking';
import { createUserSettingsRoutes } from './routes/user/user-settings';
import type { AppEnv, WorkerDeps } from './types';

export { PaymentSessionDO } from './durable-objects/payment-session-do';
export { GradingWorkflow } from './workflows/grading-workflow';
export { RemoveWatermarkWorkflow } from './workflows/remove-watermark-workflow';

export function createApp(deps?: WorkerDeps): Hono<AppEnv> {
  const instance = new Hono<AppEnv>();

  instance.use('*', corsMiddleware);
  instance.use('*', d1ModeMiddleware);

  // Public & read routes (Phase 01a)
  instance.route('/', createHealthVersionRoutes());
  instance.route('/', createLocalMediaRoutes());
  instance.route('/', createWritingQuestionsRoutes(deps));
  instance.route('/', createLeaderboardRoutes(deps));
  instance.route('/', createVocabularyRoutes());
  instance.route('/', createEmailLeadsRoutes(deps));

  // Better Auth endpoints and the Google sign-in bridge
  instance.route('/', createAuthRoutes());

  // Authenticated User CRUD routes (Phase 01b, all first-primary)
  instance.route('/', createQuotaRoutes(deps));
  instance.route('/', createUserSettingsRoutes(deps));
  instance.route('/', createAvatarRoutes(deps));
  instance.route('/', createOnboardingRoutes(deps));
  instance.route('/', createLearnRoutes(deps));
  instance.route('/', createSubmissionsRoutes(deps));
  instance.route('/', createSharedSubmissionsRoutes(deps));
  instance.route('/', createFeedbackRoutes(deps));
  instance.route('/', createTrackingRoutes(deps));
  instance.route('/', createTelemetryRoutes(deps));

  // Payment, Subscription & Webhooks (Phase 01c, all first-primary)
  instance.route('/', createPaymentOrderRoutes(deps));
  instance.route('/', createSubscriptionRoutes(deps));
  instance.route('/', createSepayWebhookRoutes(deps));

  // Direct-to-R2 Uploads & Async Grading Workflows (Phase 02 P2-B1, all first-primary)
  instance.route('/', createUploadPresignRoutes(deps));
  instance.route('/', createGradingSubmitRoutes(deps));
  instance.route('/', createGradingJobRoutes(deps));

  // Admin Controllers & RemoveWatermarkWorkflow (Phase 02 P2-B2, all first-primary)
  instance.route('/', createAdminCoreRoutes(deps));
  instance.route('/', createAdminWritingQuestionsRoutes(deps));
  instance.route('/', createAdminLearningContentRoutes(deps));

  // Internal Service API (Phase 02 P2-C, 0 CORS, first-primary)
  instance.route('/internal', createInternalRoutes(deps));

  instance.notFound(notFoundHandler);
  instance.onError(errorHandler);

  return instance;
}

export const app = createApp();

export default {
  fetch(req, env, ctx) {
    return app.fetch(req, env, ctx);
  },
  async queue(batch, env, _ctx) {
    await handleEventsQueueBatch(batch, env);
  },
} satisfies ExportedHandler<WorkerEnv, EventsQueueMessage>;
