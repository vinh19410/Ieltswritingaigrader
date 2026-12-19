export interface WorkerEnv {
  DB: D1Database;
  APP_VERSION?: string;
  GIT_SHA?: string;
  BUILD_AT?: string;
}
