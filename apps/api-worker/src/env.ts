export interface WorkerEnv {
  DB: D1Database;
  LEADERBOARD_KV: KVNamespace;
  EVENTS_QUEUE?: Queue<unknown>;
  APP_VERSION?: string;
  GIT_SHA?: string;
  BUILD_AT?: string;
  CLERK_SECRET_KEY?: string;
  CLERK_AUTHORIZED_PARTIES?: string;
  DAILY_GRADING_LIMIT?: string;
  LEARNING_CONTENT_MODEL?: string;
  LEARNING_CONTENT_BASE_URL?: string;
  LEARNING_CONTENT_API_KEY?: string;
  OPENAI_API_KEY?: string;
  OPENAI_BASE_URL?: string;
  OPENAI_MODEL?: string;
  SAMPLE_ESSAY_IMAGE_HOSTS?: string;
  R2_PUBLIC_URL?: string;
}
