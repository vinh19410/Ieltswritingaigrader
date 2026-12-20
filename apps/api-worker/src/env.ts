import type { PaymentSessionDO } from './durable-objects/payment-session-do';
import type { EventsQueueMessage } from './queues/queue-types';

export interface WorkerEnv {
  DB: D1Database;
  LEADERBOARD_KV: KVNamespace;
  PAYMENT_SESSION_DO?: DurableObjectNamespace<PaymentSessionDO>;
  EVENTS_QUEUE?: Queue<EventsQueueMessage>;
  APP_VERSION?: string;
  GIT_SHA?: string;
  BUILD_AT?: string;
  CLERK_SECRET_KEY?: string;
  CLERK_AUTHORIZED_PARTIES?: string;
  CLERK_WEBHOOK_SECRET?: string;
  DAILY_GRADING_LIMIT?: string;
  LEARNING_CONTENT_MODEL?: string;
  LEARNING_CONTENT_BASE_URL?: string;
  LEARNING_CONTENT_API_KEY?: string;
  OPENAI_API_KEY?: string;
  OPENAI_BASE_URL?: string;
  OPENAI_MODEL?: string;
  SAMPLE_ESSAY_IMAGE_HOSTS?: string;
  R2_PUBLIC_URL?: string;
  SEPAY_WEBHOOK_KEY?: string;
  SEPAY_BANK_CODE?: string;
  SEPAY_ACCOUNT_NUMBER?: string;
  RESEND_API_KEY?: string;
  RESEND_FROM_EMAIL?: string;
  DISCORD_WEBHOOK_URL?: string;
}
