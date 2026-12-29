#!/usr/bin/env node
/**
 * Checks, builds and (only with --deploy) releases the web app to the Staging Worker.
 *
 * The production Worker is called `writebuddy`, one missing flag away from
 * `writebuddy-staging`, so every value that decides where a release goes or
 * which API it calls is compared with a constant here. The first failed step
 * stops the run; nothing is uploaded before all of them pass.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { assertWebAuthBackend } from './check-web-auth-backend.mjs';

export const STAGING_WORKER = 'writebuddy-staging';
export const STAGING_API_ORIGIN = 'https://writebuddy-api-worker-staging.th-vinh102.workers.dev';
export const STAGING_WEB_ORIGIN = 'https://writebuddy-staging.th-vinh102.workers.dev';

const FLAGS = ['--deploy', '--first-deploy'];
/** The web app only knows Better Auth; without this file the source is the old Clerk version. */
const BETTER_AUTH_FILE = 'apps/web/src/app/auth/auth-client.ts';
const FORBIDDEN_IN_BUNDLE = ['api.writebuddy.io.vn', 'localhost:9001'];
const TEXT_FILE = /\.(?:css|html|js|json|map|mjs|svg|txt|webmanifest|xml)$/;
/** Prevent ambient overrides from redirecting the deploy target. */
const TARGET_OVERRIDE_VARIABLES = ['CLOUDFLARE_ENV', 'WRANGLER_CI_OVERRIDE_NAME'];

/** Throws unless the Staging Worker config can only reach the Staging Worker without routes. */
export function assertStagingWorkerConfig(config) {
  const worker = config?.worker;
  if (!worker || typeof worker !== 'object') {
    throw new Error('cloudflare.config.ts staging config has no worker definition.');
  }
  if (worker.name !== STAGING_WORKER) {
    throw new Error(`cloudflare.config.ts names the Staging Worker "${worker.name ?? 'unknown'}", expected "${STAGING_WORKER}".`);
  }
  if (worker.triggers?.length || worker.domains?.length || worker.routes?.length) {
    throw new Error('cloudflare.config.ts staging config must not contain routes, triggers, or domains.');
  }
  if (worker.assets?.notFoundHandling !== '404-page') {
    throw new Error('cloudflare.config.ts staging config must use 404-page notFoundHandling.');
  }
}

/** Throws unless the build will call the Staging API. */
export function assertStagingApiUrl(value) {
  if (!value?.trim()) throw new Error('VITE_API_URL is not set, so the web app would call localhost.');
  let url;
  try {
    url = new URL(value.trim());
  } catch {
    throw new Error('VITE_API_URL is not a valid URL.');
  }
  // The value itself is not repeated, as a mistyped URL may hold credentials.
  if (url.href !== `${STAGING_API_ORIGIN}/`) {
    throw new Error(`VITE_API_URL points at ${url.host || 'another address'}, expected exactly ${STAGING_API_ORIGIN}.`);
  }
}

/** The commit on Staging, or null when the release there has no build-info.json. */
export async function readDeployedCommit(fetchImpl = fetch) {
  let response;
  let text;
  try {
    response = await fetchImpl(`${STAGING_WEB_ORIGIN}/build-info.json`, {
      headers: { accept: 'application/json' },
      cache: 'no-store',
      redirect: 'manual',
      signal: AbortSignal.timeout(10_000),
    });
    text = await response.text();
  } catch (error) {
    throw new Error(`Could not read build-info.json from Staging (${error?.name ?? 'unknown error'}).`);
  }
  const isHtml = /^text\/html\b/.test(response.headers.get('content-type') ?? '');
  // The Worker answers unknown paths with the app; before it had a 404.html, with status 200.
  if (response.status === 404 || (response.status === 200 && isHtml)) return null;
  if (response.status !== 200) throw new Error(`build-info.json on Staging answered HTTP ${response.status}.`);
  let commit;
  try {
    commit = JSON.parse(text)?.commit;
  } catch {
    // Reported below.
  }
  if (typeof commit !== 'string' || !/^[0-9a-f]{40}$/.test(commit)) {
    throw new Error('build-info.json on Staging does not name a commit.');
  }
  return commit;
}

/** Without the last two, every address but / answers 404. */
const REQUIRED_FILES = ['index.html', '404.html', '_redirects'];

/** Throws when a file is missing that Cloudflare needs to serve the app. */
export function assertRequiredFiles(distDir) {
  for (const file of REQUIRED_FILES) {
    if (!existsSync(path.join(distDir, file))) throw new Error(`The build has no ${file}.`);
  }
}

/** Throws when the bundle is incomplete or calls an API other than Staging. */
export function assertBundle(distDir) {
  assertRequiredFiles(distDir);
  let callsStaging = false;
  for (const entry of readdirSync(distDir, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !TEXT_FILE.test(entry.name)) continue;
    const file = path.join(entry.parentPath, entry.name);
    const content = readFileSync(file, 'utf8');
    const found = FORBIDDEN_IN_BUNDLE.find((text) => content.includes(text));
    if (found) throw new Error(`The build contains "${found}" in ${path.relative(distDir, file)}.`);
    callsStaging ||= content.includes(STAGING_API_ORIGIN);
  }
  if (!callsStaging) throw new Error('The build never mentions the Staging API.');
}

function defaultRun(command, args, { env = process.env, cwd, inherit = false } = {}) {
  const result = spawnSync(command, args, { cwd, env, encoding: 'utf8', stdio: inherit ? 'inherit' : 'pipe' });
  if (result.error) throw new Error(`Could not run ${command}: ${result.error.code}.`);
  return { code: result.status ?? 1, stdout: result.stdout ?? '' };
}

/** Returns the process exit code. */
export async function runStagingDeploy(argv, env, options = {}) {
  const {
    root = fileURLToPath(new URL('..', import.meta.url)),
    run = defaultRun,
    fetchImpl = fetch,
    assertBackend = assertWebAuthBackend,
    loadStagingConfig,
    now = () => new Date(),
    log = console.log,
    logError = console.error,
  } = options;
  const unknown = argv.filter((arg) => !FLAGS.includes(arg));
  if (unknown.length > 0) {
    logError(`[staging] Unknown argument: ${unknown.join(' ')}`);
    return 1;
  }

  const webDir = path.join(root, 'apps/web');
  const configPath = path.join(webDir, 'cloudflare.config.ts');
  const distDir = path.join(webDir, 'dist');
  const git = (...args) => run('git', args, { cwd: root, env });
  const readCleanCommit = () => {
    const status = git('status', '--porcelain');
    if (status.code !== 0) throw new Error('git status failed.');
    if (status.stdout.trim()) throw new Error('The working tree has uncommitted changes.');
    const head = git('rev-parse', 'HEAD');
    const commit = head.stdout.trim();
    if (head.code !== 0 || !/^[0-9a-f]{40}$/.test(commit)) throw new Error('Could not read the current commit.');
    return commit;
  };

  let step = 'source';
  try {
    const commit = readCleanCommit();
    log(`[staging] 1/8 Clean tree at ${commit}.`);

    step = 'Worker';
    if (!existsSync(configPath)) throw new Error('apps/web/cloudflare.config.ts is missing.');
    const stagingConfig = loadStagingConfig
      ? await loadStagingConfig(configPath)
      : (await import(pathToFileURL(configPath).href)).resolveWebWorkerConfig('staging');
    assertStagingWorkerConfig(stagingConfig);
    log(`[staging] 2/8 Worker is ${STAGING_WORKER}, without routes.`);

    step = 'API address';
    assertStagingApiUrl(env.VITE_API_URL);
    log(`[staging] 3/8 The web app will call ${STAGING_API_ORIGIN}.`);

    step = 'auth in the source';
    if (!existsSync(path.join(root, BETTER_AUTH_FILE))) {
      throw new Error('This source signs users in with Clerk, which the Staging API no longer accepts.');
    }
    log('[staging] 4/8 The source uses Better Auth.');

    step = 'auth in the API';
    // Only the address: the guard's maintenance override must not apply to Staging.
    await assertBackend({ VITE_API_URL: STAGING_API_ORIGIN }, { log });
    log('[staging] 5/8 The Staging API uses Better Auth.');

    step = 'release on Staging';
    const deployed = await readDeployedCommit(fetchImpl);
    if (deployed === null) {
      if (!argv.includes('--first-deploy')) {
        throw new Error(
          'Staging has no build-info.json, so what would be replaced is unknown. Check it, then add --first-deploy.',
        );
      }
      log('[staging] 6/8 Staging has no build-info.json; accepted with --first-deploy.');
    } else {
      const ancestor = git('merge-base', '--is-ancestor', deployed, commit).code;
      if (ancestor === 1) throw new Error(`Staging runs ${deployed}, which this branch does not contain.`);
      if (ancestor !== 0) throw new Error(`Staging runs ${deployed}, which this clone does not know. Run git fetch.`);
      log(`[staging] 6/8 Staging runs ${deployed}, which this branch contains.`);
    }

    step = 'build';
    const variables = Object.keys(env).filter((name) => name.startsWith('VITE_') && env[name]).sort();
    log(`[staging] Building with ${variables.join(', ')} (values not shown).`);
    if (!env.VITE_TURNSTILE_SITE_KEY?.trim()) {
      log('[staging] WARNING: VITE_TURNSTILE_SITE_KEY is not set. Sign-up will show no Turnstile check.');
    }
    const buildEnv = { ...env, VITE_API_URL: STAGING_API_ORIGIN };
    const build = run('pnpm', ['--filter', '@writebuddy/web...', 'build'], { cwd: root, env: buildEnv, inherit: true });
    if (build.code !== 0) throw new Error(`The build failed with exit code ${build.code}.`);
    assertBundle(distDir);
    if (readCleanCommit() !== commit) throw new Error('The commit changed during the build.');
    log('[staging] 7/8 The build only calls the Staging API.');

    step = 'build info';
    const buildInfo = { commit, auth: 'better-auth', builtAt: now().toISOString() };
    writeFileSync(path.join(distDir, 'build-info.json'), `${JSON.stringify(buildInfo, null, 2)}\n`);
    log('[staging] 8/8 Wrote build-info.json.');

    if (!argv.includes('--deploy')) {
      log('[staging] OK: every check passed. Nothing was deployed; add --deploy to release.');
      return 0;
    }

    step = 'deploy';
    const deployEnv = { ...env, CF_SEND_TELEMETRY: 'false' };
    for (const name of TARGET_OVERRIDE_VARIABLES) delete deployEnv[name];
    const deploy = run(
      'pnpm',
      ['--dir', webDir, 'exec', 'cf', 'deploy', './dist', '--mode', 'staging'],
      { cwd: root, env: deployEnv, inherit: true },
    );
    if (deploy.code !== 0) throw new Error(`cf deploy failed with exit code ${deploy.code}.`);
    log(`[staging] Deployed ${commit}. Check ${STAGING_WEB_ORIGIN}/build-info.json, then sign in.`);
    return 0;
  } catch (error) {
    logError(`[staging] STOPPED at "${step}": ${error.message}`);
    return 1;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await runStagingDeploy(process.argv.slice(2), process.env);
}
