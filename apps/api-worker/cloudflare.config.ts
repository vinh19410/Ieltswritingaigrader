import { bindings, defineConfig, exports as cfExports, triggers } from 'cf/config';

export const API_WORKER_TARGETS = {
  staging: {
    worker: 'writebuddy-api-worker-staging',
    origin: 'https://writebuddy-api-worker-staging.th-vinh102.workers.dev',
  },
  production: {
    worker: 'writebuddy-api-worker',
    origin: 'https://writebuddy-api-worker.th-vinh102.workers.dev',
  },
} as const;

export type ApiWorkerDeployTarget = keyof typeof API_WORKER_TARGETS;

const PLACEHOLDER_D1_ID = '00000000-0000-0000-0000-000000000000';
const LOCAL_DEV_D1_ID = '11111111-1111-4111-8111-111111111111';
const PLACEHOLDER_KV_ID = '0'.repeat(32);
const STAGING_RESOURCES = {
  database: 'writebuddy-db-staging',
  bucket: 'writebuddy-media-staging',
  queue: 'writebuddy-events-staging',
  deadLetterQueue: 'writebuddy-events-dlq-staging',
};
const STAGING_DAILY_GRADING_LIMIT = '50';
const RESOURCE_NAME_RE = /^[a-z0-9][a-z0-9_-]{1,62}$/;
const UUID_RE = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const HEX_32_RE = /^[0-9a-f]{32}$/;

export interface ApiWorkerResources {
  databaseId: string;
  kvId: string;
  database: string;
  bucket: string;
  queue: string;
  deadLetterQueue: string;
}

function readRequiredEnv(
  env: Record<string, string | undefined>,
  name: string,
  pattern: RegExp,
): string {
  const value = env[name]?.trim();
  if (!value) throw new Error(`${name} is not set.`);
  if (!pattern.test(value)) throw new Error(`${name} has an unexpected format.`);
  return value;
}

/** Validates resource IDs and names for a Staging or Production deploy. */
export function readApiWorkerResources(
  target: ApiWorkerDeployTarget,
  env: Record<string, string | undefined>,
): ApiWorkerResources {
  const resources: ApiWorkerResources = {
    databaseId: readRequiredEnv(env, 'D1_DATABASE_ID', UUID_RE),
    kvId: readRequiredEnv(env, 'LEADERBOARD_KV_ID', HEX_32_RE),
    ...STAGING_RESOURCES,
  };
  if (resources.databaseId === PLACEHOLDER_D1_ID) {
    throw new Error('D1_DATABASE_ID is the placeholder.');
  }
  if (resources.kvId === PLACEHOLDER_KV_ID) {
    throw new Error('LEADERBOARD_KV_ID is the placeholder.');
  }
  if (target === 'staging') return resources;

  const prodNameVars: ReadonlyArray<[keyof typeof STAGING_RESOURCES, string]> = [
    ['database', 'D1_DATABASE_NAME'],
    ['bucket', 'R2_BUCKET_NAME'],
    ['queue', 'EVENTS_QUEUE_NAME'],
    ['deadLetterQueue', 'EVENTS_DLQ_NAME'],
  ];
  for (const [key, envName] of prodNameVars) {
    resources[key] = readRequiredEnv(env, envName, RESOURCE_NAME_RE);
    if (resources[key].includes('staging')) {
      throw new Error(`${envName} names a Staging resource.`);
    }
  }
  if (resources.queue === resources.deadLetterQueue) {
    throw new Error('EVENTS_QUEUE_NAME and EVENTS_DLQ_NAME must differ.');
  }
  return resources;
}

export function resolveApiWorkerConfig(
  mode: string | undefined,
  env: Record<string, string | undefined> = process.env,
) {
  const isLocal =
    mode === undefined || mode === 'local' || mode === 'development' || mode === 'test';
  if (!isLocal && mode !== 'staging' && mode !== 'production') {
    throw new Error(`Unsupported mode "${mode}" for apps/api-worker/cloudflare.config.ts.`);
  }

  const isProduction = mode === 'production';
  const isStaging = mode === 'staging';

  const workerName = isLocal
    ? 'writebuddy-api-worker'
    : API_WORKER_TARGETS[mode].worker;

  const resources: ApiWorkerResources = isLocal
    ? {
        databaseId: LOCAL_DEV_D1_ID,
        kvId: PLACEHOLDER_KV_ID,
        ...STAGING_RESOURCES,
      }
    : readApiWorkerResources(mode, env);

  const gradingWorkflowName = isProduction
    ? 'grading-workflow-production'
    : 'grading-workflow';
  const removeWatermarkWorkflowName = isProduction
    ? 'remove-watermark-workflow-production'
    : 'remove-watermark-workflow';
  const rateLimitNamespace = isProduction ? '2001' : '1001';

  const appVersion = env.APP_VERSION?.trim() || '0.0.1';
  const gitSha = env.GIT_SHA?.trim() || 'local';
  const buildAt = env.BUILD_AT?.trim() || '1970-01-01T00:00:00.000Z';

  return {
    worker: {
      name: workerName,
      entrypoint: './src/index.ts',
      compatibilityDate: '2026-08-04',
      compatibilityFlags: ['nodejs_compat'],
      env: {
        APP_VERSION: bindings.text(appVersion),
        GIT_SHA: bindings.text(gitSha),
        BUILD_AT: bindings.text(buildAt),
        ...(isStaging ? { DAILY_GRADING_LIMIT: bindings.text(STAGING_DAILY_GRADING_LIMIT) } : {}),
        DB: bindings.d1({ id: resources.databaseId, name: resources.database }),
        LEADERBOARD_KV: bindings.kv({ id: resources.kvId }),
        R2_BUCKET: bindings.r2({ name: resources.bucket }),
        EVENTS_QUEUE: bindings.queue({ name: resources.queue }),
        // Email Service. Changing the sender also means changing EMAIL_FROM in each environment.
        EMAIL: bindings.sendEmail({ allowedSenderAddresses: ['noreply@writebuddy.io.vn'] }),
        INTERNAL_RATE_LIMITER: bindings.rateLimit({
          namespace: rateLimitNamespace,
          simple: { limit: 60, period: 60 },
        }),
        PAYMENT_SESSION_DO: bindings.durableObject({
          worker: workerName,
          exportName: 'PaymentSessionDO',
        }),
        GRADING_WORKFLOW: bindings.workflow({
          name: gradingWorkflowName,
          worker: workerName,
          exportName: 'GradingWorkflow',
        }),
        REMOVE_WATERMARK_WORKFLOW: bindings.workflow({
          name: removeWatermarkWorkflowName,
          worker: workerName,
          exportName: 'RemoveWatermarkWorkflow',
        }),
      },
      exports: {
        PaymentSessionDO: cfExports.durableObject({ storage: 'sqlite' }),
        GradingWorkflow: cfExports.workflow({ name: gradingWorkflowName }),
        RemoveWatermarkWorkflow: cfExports.workflow({ name: removeWatermarkWorkflowName }),
      },
      triggers: [
        triggers.queue({
          name: resources.queue,
          maxBatchSize: 20,
          maxBatchTimeout: 5,
          maxRetries: 5,
          deadLetterQueue: resources.deadLetterQueue,
        }),
      ],
    },
  };
}

export default defineConfig(({ mode }) => resolveApiWorkerConfig(mode, process.env));
