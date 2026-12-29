#!/usr/bin/env node
/**
 * Migrates D1 and releases the API Worker to Staging or production using `cf`.
 *
 *   node scripts/deploy-api-worker.mjs staging|production [--deploy]
 *
 * apps/api-worker/cloudflare.config.ts selects resource IDs and names by `--mode`
 * (`staging` or `production`) from validated environment variables. Without
 * `--deploy`, this script stops after `cf build` and `cf deploy --prebuilt --dry-run`.
 *
 * Note: `cf deploy` preserves remote Secrets (`keepSecrets: true`) but does NOT
 * preserve plaintext variables set only in the Cloudflare Dashboard (`keepVars: false`).
 * Store per-environment runtime values as Secrets (`cf workers secrets update`) or
 * declare non-secret values in `apps/api-worker/cloudflare.config.ts`.
 */
import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { isVersionTag } from './next-release-version.mjs';

export const TARGETS = {
  staging: {
    worker: 'writebuddy-api-worker-staging',
    origin: 'https://writebuddy-api-worker-staging.th-vinh102.workers.dev',
  },
  production: {
    worker: 'writebuddy-api-worker',
    origin: 'https://writebuddy-api-worker.th-vinh102.workers.dev',
  },
};

const PLACEHOLDER_D1_ID = '00000000-0000-0000-0000-000000000000';
const PLACEHOLDER_KV_ID = '0'.repeat(32);
/** Names in the Staging configuration. */
const TEMPLATE = {
  database: 'writebuddy-db-staging',
  bucket: 'writebuddy-media-staging',
  queue: 'writebuddy-events-staging',
  deadLetterQueue: 'writebuddy-events-dlq-staging',
};
const RESOURCE_NAME = /^[a-z0-9][a-z0-9_-]{1,62}$/;
const FULL_SHA = /^[0-9a-f]{40}$/;
/** Prevent ambient overrides from redirecting the deploy target. */
const TARGET_OVERRIDE_VARIABLES = ['CLOUDFLARE_ENV', 'WRANGLER_CI_OVERRIDE_NAME'];
const D1_MIGRATIONS_DIR = '../../packages/db-d1/drizzle';

function read(env, name, pattern) {
  const value = env[name]?.trim();
  if (!value) throw new Error(`${name} is not set.`);
  if (!pattern.test(value)) throw new Error(`${name} has an unexpected format.`);
  return value;
}

/** Resource names and IDs of one environment, all checked. */
export function readResources(target, env) {
  const resources = {
    databaseId: read(env, 'D1_DATABASE_ID', /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/),
    kvId: read(env, 'LEADERBOARD_KV_ID', /^[0-9a-f]{32}$/),
    ...TEMPLATE,
  };
  if (resources.databaseId === PLACEHOLDER_D1_ID) throw new Error('D1_DATABASE_ID is the placeholder.');
  if (resources.kvId === PLACEHOLDER_KV_ID) throw new Error('LEADERBOARD_KV_ID is the placeholder.');
  if (target === 'staging') return resources;

  const names = {
    database: 'D1_DATABASE_NAME',
    bucket: 'R2_BUCKET_NAME',
    queue: 'EVENTS_QUEUE_NAME',
    deadLetterQueue: 'EVENTS_DLQ_NAME',
  };
  for (const [key, name] of Object.entries(names)) {
    resources[key] = read(env, name, RESOURCE_NAME);
    if (resources[key].includes('staging')) throw new Error(`${name} names a Staging resource.`);
  }
  if (resources.queue === resources.deadLetterQueue) {
    throw new Error('EVENTS_QUEUE_NAME and EVENTS_DLQ_NAME must differ.');
  }
  return resources;
}

async function getJson(fetchImpl, url) {
  const response = await fetchImpl(url, {
    headers: { accept: 'application/json' },
    cache: 'no-store',
    signal: AbortSignal.timeout(10_000),
  });
  if (response.status !== 200) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

function defaultRun(command, args, { env = process.env, cwd, inherit = false } = {}) {
  const result = spawnSync(command, args, {
    cwd,
    env,
    encoding: 'utf8',
    stdio: inherit ? 'inherit' : ['ignore', 'pipe', 'inherit'],
  });
  if (result.error) throw new Error(`Could not run ${command}: ${result.error.code}.`);
  return { code: result.status ?? 1, stdout: result.stdout ?? '' };
}

/** Returns the process exit code. */
export async function runApiDeploy(argv, env, options = {}) {
  const {
    root = fileURLToPath(new URL('..', import.meta.url)),
    run = defaultRun,
    fetchImpl = fetch,
    now = () => new Date(),
    sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    attempts = 20,
    log = console.log,
    logError = console.error,
  } = options;
  const [target, ...flags] = argv;
  if (!Object.hasOwn(TARGETS, target ?? '') || flags.some((flag) => flag !== '--deploy')) {
    logError('[api-deploy] Usage: deploy-api-worker.mjs staging|production [--deploy]');
    return 1;
  }

  const { worker, origin } = TARGETS[target];
  const workerDir = path.join(root, 'apps/api-worker');
  const configPath = path.join(workerDir, 'cloudflare.config.ts');
  const git = (...args) => run('git', args, { cwd: root, env });
  const summary = (text) => {
    log(`[api-deploy] ${text}`);
    if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, `- ${text}\n`);
  };

  let step = 'settings';
  try {
    const release = env.RELEASE_VERSION?.trim();
    if (!isVersionTag(release)) throw new Error('RELEASE_VERSION must look like v1.2.3.');
    const version = release.slice(1);
    const commit = git('rev-parse', 'HEAD').stdout.trim();
    if (!FULL_SHA.test(commit)) throw new Error('Could not read the current commit.');
    const resources = readResources(target, env);
    if (!existsSync(configPath)) throw new Error('apps/api-worker/cloudflare.config.ts is missing.');

    const cfEnv = {
      ...env,
      CI: 'true',
      APP_VERSION: version,
      GIT_SHA: commit,
      BUILD_AT: now().toISOString(),
      CF_SEND_TELEMETRY: 'false',
    };
    for (const name of TARGET_OVERRIDE_VARIABLES) delete cfEnv[name];

    const cf = (args, inherit = true) =>
      run('pnpm', ['--dir', workerDir, 'exec', 'cf', ...args], {
        cwd: root,
        env: cfEnv,
        inherit,
      });

    step = 'running version';
    let running = null;
    try {
      running = await getJson(fetchImpl, `${origin}/version`);
    } catch (error) {
      // A missing or broken Worker must not block the release that creates or repairs it.
      log(`[api-deploy] ${worker} gives no version (${error?.message ?? 'unknown error'}).`);
    }
    // Production may go back to an older version on purpose; Staging only moves forward.
    if (target === 'staging' && FULL_SHA.test(running?.gitSha ?? '')) {
      if (git('merge-base', '--is-ancestor', running.gitSha, commit).code !== 0) {
        throw new Error(`Staging runs ${running.gitSha}, which this commit does not contain.`);
      }
    }

    step = 'bundle';
    if (cf(['build', '--mode', target]).code !== 0) throw new Error('The Worker does not build.');
    if (cf(['deploy', '--prebuilt', '--dry-run', '--mode', target, '--no-provision']).code !== 0) {
      throw new Error('The Worker bundle failed dry-run validation.');
    }
    if (!flags.includes('--deploy')) {
      log('[api-deploy] OK: nothing was deployed; add --deploy to release.');
      return 0;
    }

    step = 'D1 restore point';
    const info = cf(['d1', 'time-travel', 'get-bookmark', resources.databaseId], false);
    const bookmark = /"bookmark"\s*:\s*"([0-9a-f-]+)"/.exec(info.stdout)?.[1];
    if (info.code !== 0 || !bookmark) throw new Error('Could not read the D1 bookmark, so there is no way back.');
    summary(`API before this deploy: \`${running?.version ?? 'unknown'}\` (\`${running?.gitSha ?? 'unknown'}\`)`);
    summary(`D1 bookmark before migrations: \`${bookmark}\``);

    step = 'D1 migrations';
    if (cf(['d1', 'migrations', 'apply', resources.databaseId, '--dir', D1_MIGRATIONS_DIR]).code !== 0) {
      throw new Error('A migration failed. The Worker was not changed.');
    }

    step = 'deploy';
    // `--force` prevents CI aborts when secrets were updated remotely on the Dashboard.
    const deploy = cf([
      'deploy',
      '--prebuilt',
      '--mode', target,
      '--no-provision',
      '--force',
      '--tag', release,
      '--message', `${release} ${commit}`,
    ]);
    if (deploy.code !== 0) throw new Error('cf deploy failed.');

    step = 'check after deploy';
    let problem;
    for (let attempt = 1; attempt <= attempts; attempt += 1) {
      if (attempt > 1) await sleep(3_000);
      try {
        const live = await getJson(fetchImpl, `${origin}/version`);
        if (live.version !== version || live.gitSha !== commit) throw new Error('/version is still another release');
        const health = await getJson(fetchImpl, `${origin}/health`);
        if (health.status !== 'ok') throw new Error('/health is not ok');
        const auth = await getJson(fetchImpl, `${origin}/api/auth/ok`);
        if (auth.ok !== true) throw new Error('/api/auth/ok is not ok');
        problem = undefined;
        break;
      } catch (error) {
        problem = error?.message ?? 'unknown error';
        log(`[api-deploy] Check ${attempt}/${attempts}: ${problem}`);
      }
    }
    if (problem) throw new Error(`${worker} did not become healthy: ${problem}.`);
    summary(`API now: \`${version}\` (\`${commit}\`)`);
    return 0;
  } catch (error) {
    logError(`[api-deploy] STOPPED at "${step}": ${error.message}`);
    return 1;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await runApiDeploy(process.argv.slice(2), process.env);
}
