import type { PaymentSessionDO } from './durable-objects/payment-session-do';
import type { EventsQueueMessage } from './queues/queue-types';
import type { GradingWorkflowParams } from './workflows/grading-types';
import type { RemoveWatermarkWorkflowParams } from './workflows/remove-watermark-workflow';

export interface RateLimiterBinding {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

export interface WorkerEnv {
  DB: D1Database;
  LEADERBOARD_KV: KVNamespace;
  R2_BUCKET?: R2Bucket;
  GRADING_WORKFLOW?: Workflow<GradingWorkflowParams>;
  REMOVE_WATERMARK_WORKFLOW?: Workflow<RemoveWatermarkWorkflowParams>;
  PAYMENT_SESSION_DO?: DurableObjectNamespace<PaymentSessionDO>;
  EVENTS_QUEUE?: Queue<EventsQueueMessage>;
  EMAIL?: SendEmail;
  INTERNAL_RATE_LIMITER?: RateLimiterBinding;
  APP_VERSION?: string;
  GIT_SHA?: string;
  BUILD_AT?: string;
  BETTER_AUTH_SECRET?: string;
  BETTER_AUTH_URL?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  AUTH_REQUIRE_EMAIL_VERIFICATION?: string;
  TURNSTILE_SECRET_KEY?: string;
  DAILY_GRADING_LIMIT?: string;
  LEARNING_CONTENT_MODEL?: string;
  LEARNING_CONTENT_BASE_URL?: string;
  LEARNING_CONTENT_API_KEY?: string;
  OPENAI_API_KEY?: string;
  OPENAI_BASE_URL?: string;
  OPENAI_MODEL?: string;
  OPENAI_MODEL_TASK1?: string;
  OPENAI_VISION_MODEL?: string;
  OPENAI_VISION_API_KEY?: string;
  OPENAI_VISION_BASE_URL?: string;
  SAMPLE_ESSAY_IMAGE_HOSTS?: string;
  R2_PUBLIC_URL?: string;
  R2_ACCOUNT_ID?: string;
  R2_BUCKET_NAME?: string;
  R2_ACCESS_KEY_ID?: string;
  R2_SECRET_ACCESS_KEY?: string;
  WEB_APP_ORIGIN?: string;
  CORS_ORIGIN?: string;
  LOCAL_DEV_MODE?: string;
  SEPAY_WEBHOOK_KEY?: string;
  SEPAY_BANK_CODE?: string;
  SEPAY_ACCOUNT_NUMBER?: string;
  /** Sender address; email stays off in an environment that does not set it. */
  EMAIL_FROM?: string;
  DISCORD_WEBHOOK_URL?: string;
  ADMIN_USER_IDS?: string;
  CONTENT_EDITOR_USER_IDS?: string;
  GITHUB_WORKFLOW_DISPATCH_TOKEN?: string;
  GITHUB_REPO?: string;
  GITHUB_WORKFLOW_REF?: string;
  INTERNAL_SERVICE_TOKEN?: string;
  CF_ACCESS_AUD?: string;
  CF_ACCESS_TEAM_DOMAIN?: string;
  CF_ACCESS_CLIENT_ID?: string;
  CF_ACCESS_CLIENT_SECRET?: string;
}
