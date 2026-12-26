#!/usr/bin/env node
/**
 * Builds the web app for production, checks it and (only with --deploy) releases
 * it to the Worker behind writebuddy.io.vn.
 *
 * The build is refused while the production API does not serve Better Auth,
 * because every user would be locked out.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { assertWebAuthBackend } from './check-web-auth-backend.mjs';
import { TARGETS } from './deploy-api-worker.mjs';
import { isVersionTag } from './next-release-version.mjs';

export const PRODUCTION_WORKER = 'write-buddy';
export const PRODUCTION_API_ORIGIN = 'https://api.writebuddy.io.vn';
export const PRODUCTION_WEB_ORIGIN = 'https://writebuddy.io.vn';

const FORBIDDEN_IN_BUNDLE = [TARGETS.staging.origin, 'localhost:9201'];
const TEXT_FILE = /\.(?:css|html|js|json|map|mjs|svg|txt|webmanifest|xml)$/;
const EXPECTED_VARIABLES = [
  'VITE_TURNSTILE_SITE_KEY',
  'VITE_GOOGLE_SIGN_IN_ENABLED',
  'VITE_SENTRY_DSN',
  'VITE_FB_PIXEL_ID',
];
/** Wrangler would let these replace the Worker name or pick another environment. */
const WRANGLER_TARGET_VARIABLES = ['CLOUDFLARE_ENV', 'WRANGLER_CI_OVERRIDE_NAME'];

/** Throws when the bundle is incomplete or calls an API other than production. */
export function assertProductionBundle(distDir) {
  if (!existsSync(path.join(distDir, 'index.html'))) throw new Error('The build has no index.html.');
  let callsProduction = false;
  for (const entry of readdirSync(distDir, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !TEXT_FILE.test(entry.name)) continue;
    const file = path.join(entry.parentPath, entry.name);
    const content = readFileSync(file, 'utf8');
    const found = FORBIDDEN_IN_BUNDLE.find((text) => content.includes(text));
    if (found) throw new Error(`The build contains "${found}" in ${path.relative(distDir, file)}.`);
    callsProduction ||= content.includes(PRODUCTION_API_ORIGIN);
  }
  if (!callsProduction) throw new Error('The build never mentions the production API.');
}

function defaultRun(command, args, { env = process.env, cwd, inherit = false } = {}) {
  const result = spawnSync(command, args, { cwd, env, encoding: 'utf8', stdio: inherit ? 'inherit' : 'pipe' });
  if (result.error) throw new Error(`Could not run ${command}: ${result.error.code}.`);
  return { code: result.status ?? 1, stdout: result.stdout ?? '' };
}

/** Returns the process exit code. */
export async function runProductionWebDeploy(argv, env, options = {}) {
  const {
    root = fileURLToPath(new URL('..', import.meta.url)),
    run = defaultRun,
    fetchImpl = fetch,
    assertBackend = assertWebAuthBackend,
    now = () => new Date(),
    sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    attempts = 20,
    log = console.log,
    logError = console.error,
  } = options;
  if (argv.some((arg) => arg !== '--deploy')) {
    logError('[web-production] Usage: deploy-web-production.mjs [--deploy]');
    return 1;
  }

  const distDir = path.join(root, 'apps/web/dist');
  let step = 'settings';
  try {
    const release = env.RELEASE_VERSION?.trim();
    if (!isVersionTag(release)) throw new Error('RELEASE_VERSION must look like v1.2.3.');
    const commit = run('git', ['rev-parse', 'HEAD'], { cwd: root, env }).stdout.trim();
    if (!/^[0-9a-f]{40}$/.test(commit)) throw new Error('Could not read the current commit.');
    for (const name of EXPECTED_VARIABLES) {
      if (!env[name]?.trim()) log(`[web-production] WARNING: ${name} is not set.`);
    }

    step = 'auth in the API';
    // The second address is only asked while the public one answers with the maintenance page.
    await assertBackend(
      { VITE_API_URL: PRODUCTION_API_ORIGIN, WEB_AUTH_GUARD_API_URL: TARGETS.production.origin },
      { log },
    );

    step = 'build';
    const buildEnv = { ...env, VITE_API_URL: PRODUCTION_API_ORIGIN };
    const build = run('pnpm', ['--filter', '@writebuddy/web', 'build'], { cwd: root, env: buildEnv, inherit: true });
    if (build.code !== 0) throw new Error(`The build failed with exit code ${build.code}.`);
    assertProductionBundle(distDir);
    const buildInfo = { version: release.slice(1), commit, auth: 'better-auth', builtAt: now().toISOString() };
    writeFileSync(path.join(distDir, 'build-info.json'), `${JSON.stringify(buildInfo, null, 2)}\n`);
    if (!argv.includes('--deploy')) {
      log('[web-production] OK: nothing was deployed; add --deploy to release.');
      return 0;
    }

    step = 'deploy';
    const deployEnv = { ...env };
    for (const name of WRANGLER_TARGET_VARIABLES) delete deployEnv[name];
    const deploy = run(
      'pnpm',
      // Wrangler is only installed for the API Worker.
      [
        '--filter', '@writebuddy/api-worker', 'exec', 'wrangler', 'deploy',
        '--config', path.join(root, 'apps/web/wrangler.toml'), '--name', PRODUCTION_WORKER,
        '--tag', release, '--message', `${release} ${commit}`,
      ],
      { cwd: root, env: deployEnv, inherit: true },
    );
    if (deploy.code !== 0) throw new Error(`wrangler deploy failed with exit code ${deploy.code}.`);

    step = 'check after deploy';
    for (let attempt = 1; attempt <= attempts; attempt += 1) {
      if (attempt > 1) await sleep(3_000);
      try {
        const response = await fetchImpl(`${PRODUCTION_WEB_ORIGIN}/build-info.json`, {
          cache: 'no-store',
          signal: AbortSignal.timeout(10_000),
        });
        // A release without this file answers with index.html, which is not JSON.
        if ((await response.json()).commit === commit) {
          log(`[web-production] ${PRODUCTION_WEB_ORIGIN} runs ${release} (${commit}).`);
          return 0;
        }
      } catch {
        // Tried again below.
      }
      log(`[web-production] Check ${attempt}/${attempts}: still another release.`);
    }
    throw new Error(`${PRODUCTION_WEB_ORIGIN} does not serve ${release}.`);
  } catch (error) {
    logError(`[web-production] STOPPED at "${step}": ${error.message}`);
    return 1;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await runProductionWebDeploy(process.argv.slice(2), process.env);
}
