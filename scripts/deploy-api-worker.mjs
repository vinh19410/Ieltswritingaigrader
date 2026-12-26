#!/usr/bin/env node
/**
 * Migrates D1 and releases the API Worker to Staging or production.
 *
 *   node scripts/deploy-api-worker.mjs staging|production [--deploy]
 *
 * apps/api-worker/wrangler.toml is a template with placeholder IDs. This script
 * fills in one environment, writes the result to a Git-ignored file and uses
 * only that file. Without --deploy it stops after bundling the Worker.
 */
import { spawnSync } from 'node:child_process';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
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
/** Names in the template belong to Staging. */
const TEMPLATE = {
  database: 'writebuddy-db-staging',
  bucket: 'writebuddy-media-staging',
  queue: 'writebuddy-events-staging',
  deadLetterQueue: 'writebuddy-events-dlq-staging',
};
/** The browser tests grade an essay on every push; the default free limit is 3 a day. */
const STAGING_DAILY_GRADING_LIMIT = 50;
const RESOURCE_NAME = /^[a-z0-9][a-z0-9_-]{1,62}$/;
const FULL_SHA = /^[0-9a-f]{40}$/;
/** Wrangler would let these replace the Worker name or pick another environment. */
const WRANGLER_TARGET_VARIABLES = ['CLOUDFLARE_ENV', 'WRANGLER_CI_OVERRIDE_NAME'];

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

/** Fills the template. A line that moved or was renamed stops the release instead of being skipped. */
export function renderConfig(template, target, resources) {
  let config = template;
  const replace = (from, to, times = 1) => {
    const parts = config.split(from);
    if (parts.length !== times + 1) {
      throw new Error(`wrangler.toml has \`${from}\` ${parts.length - 1} times, expected ${times}.`);
    }
    config = parts.join(to);
  };

  replace('name = "writebuddy-api-worker"', `name = "${TARGETS[target].worker}"`);
  replace(`database_id = "${PLACEHOLDER_D1_ID}"`, `database_id = "${resources.databaseId}"`);
  replace(`id = "${PLACEHOLDER_KV_ID}"`, `id = "${resources.kvId}"`);
  replace(`database_name = "${TEMPLATE.database}"`, `database_name = "${resources.database}"`);
  replace(`bucket_name = "${TEMPLATE.bucket}"`, `bucket_name = "${resources.bucket}"`);
  replace(`queue = "${TEMPLATE.queue}"`, `queue = "${resources.queue}"`, 2);
  replace(`dead_letter_queue = "${TEMPLATE.deadLetterQueue}"`, `dead_letter_queue = "${resources.deadLetterQueue}"`);
  if (target === 'staging') {
    replace('[vars]\n', `[vars]\nDAILY_GRADING_LIMIT = "${STAGING_DAILY_GRADING_LIMIT}"\n`);
  }
  if (target === 'production') {
    // Workflow names and rate-limit namespaces are shared by the whole account.
    replace('name = "grading-workflow"', 'name = "grading-workflow-production"');
    replace('name = "remove-watermark-workflow"', 'name = "remove-watermark-workflow-production"');
    replace('namespace_id = "1001"', 'namespace_id = "2001"');
    if (/staging/i.test(config)) throw new Error('The production config still mentions Staging.');
  }
  return config;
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
  const configPath = path.join(root, 'apps/api-worker/wrangler.deploy.toml');
  const wranglerEnv = { ...env };
  for (const name of WRANGLER_TARGET_VARIABLES) delete wranglerEnv[name];
  const wrangler = (args, inherit = true) =>
    run('pnpm', ['--filter', '@writebuddy/api-worker', 'exec', 'wrangler', ...args, '--config', configPath], {
      cwd: root,
      env: wranglerEnv,
      inherit,
    });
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
    const template = readFileSync(path.join(root, 'apps/api-worker/wrangler.toml'), 'utf8');
    writeFileSync(configPath, renderConfig(template, target, resources));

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
    if (wrangler(['deploy', '--dry-run']).code !== 0) throw new Error('The Worker does not bundle.');
    if (!flags.includes('--deploy')) {
      log('[api-deploy] OK: nothing was deployed; add --deploy to release.');
      return 0;
    }

    step = 'D1 restore point';
    const info = wrangler(['d1', 'time-travel', 'info', resources.database, '--json'], false);
    const bookmark = /"bookmark"\s*:\s*"([0-9a-f-]+)"/.exec(info.stdout)?.[1];
    if (info.code !== 0 || !bookmark) throw new Error('Could not read the D1 bookmark, so there is no way back.');
    summary(`API before this deploy: \`${running?.version ?? 'unknown'}\` (\`${running?.gitSha ?? 'unknown'}\`)`);
    summary(`D1 bookmark before migrations: \`${bookmark}\``);

    step = 'D1 migrations';
    if (wrangler(['d1', 'migrations', 'apply', resources.database, '--remote']).code !== 0) {
      throw new Error('A migration failed. The Worker was not changed.');
    }

    step = 'deploy';
    const deploy = wrangler([
      'deploy',
      // Without this flag Wrangler deletes the variables that were set in the Dashboard.
      '--keep-vars',
      '--var', `APP_VERSION:${version}`,
      '--var', `GIT_SHA:${commit}`,
      '--var', `BUILD_AT:${now().toISOString()}`,
      '--tag', release,
      '--message', `${release} ${commit}`,
    ]);
    if (deploy.code !== 0) throw new Error('wrangler deploy failed.');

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
