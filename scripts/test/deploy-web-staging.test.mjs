import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { resolveWebWorkerConfig } from '../../apps/web/cloudflare.config.ts';
import { STAGING_API_ORIGIN, STAGING_WEB_ORIGIN, STAGING_WORKER, runStagingDeploy } from '../deploy-web-staging.mjs';

const HEAD = 'a'.repeat(40);
const DEPLOYED = 'b'.repeat(40);
const STAGING_CONFIG = resolveWebWorkerConfig('staging');
const SECRET = 'not-for-the-log';

const answer = (status, body, type = 'application/json') => async () =>
  new Response(body, { status, headers: { 'content-type': type } });
const deployedInfo = answer(200, JSON.stringify({ commit: DEPLOYED }));
const spaFallback = answer(200, '<!DOCTYPE html><title>WriteBuddy</title>', 'text/html');

const PAGES = { 'index.html': '<div id="root"></div>', '404.html': '<div id="root"></div>', _redirects: '' };

/** A fake repository; no process is started and no request leaves the test. */
async function release(t, args = [], over = {}) {
  const root = mkdtempSync(path.join(tmpdir(), 'deploy-web-staging-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const web = path.join(root, 'apps/web');
  mkdirSync(path.join(web, 'src/app/auth'), { recursive: true });
  writeFileSync(path.join(web, 'cloudflare.config.ts'), 'export default {};');
  if (over.source !== 'clerk') writeFileSync(path.join(web, 'src/app/auth/auth-client.ts'), '');

  const calls = [];
  const output = [];
  const statuses = [...(over.gitStatus ?? [])];
  const run = (command, argv, options) => {
    const line = [command, ...argv].join(' ');
    calls.push({ line, env: options.env });
    if (line === 'git status --porcelain') return { code: 0, stdout: statuses.shift() ?? '' };
    if (line === 'git rev-parse HEAD') return { code: 0, stdout: `${HEAD}\n` };
    if (line.startsWith('git merge-base')) return { code: over.ancestor ?? 0, stdout: '' };
    if (line === 'pnpm --filter @writebuddy/web... build') {
      const files = over.files ?? { ...PAGES, 'assets/app.js': `fetch("${STAGING_API_ORIGIN}")` };
      for (const [name, content] of Object.entries(files)) {
        mkdirSync(path.dirname(path.join(web, 'dist', name)), { recursive: true });
        writeFileSync(path.join(web, 'dist', name), content);
      }
      return { code: over.buildCode ?? 0, stdout: '' };
    }
    if (line.includes('cf deploy')) return { code: over.deployCode ?? 0, stdout: '' };
    throw new Error(`Unexpected command: ${line}`);
  };
  const log = (line) => output.push(line);
  const requests = [];
  const code = await runStagingDeploy(
    args,
    { VITE_API_URL: STAGING_API_ORIGIN, VITE_TURNSTILE_SITE_KEY: SECRET, ...over.env },
    {
      root,
      run,
      loadStagingConfig: async () => over.config ?? STAGING_CONFIG,
      now: () => new Date('2026-12-24T00:00:00Z'),
      log,
      logError: log,
      assertBackend: async (env) => {
        requests.push(env);
        if (over.backendError) throw new Error(over.backendError);
      },
      fetchImpl: async (url) => {
        requests.push(url);
        return (over.fetchImpl ?? deployedInfo)();
      },
    },
  );
  const lines = calls.map(({ line }) => line);
  return {
    code,
    root,
    calls,
    requests,
    output: output.join('\n'),
    built: lines.some((line) => line === 'pnpm --filter @writebuddy/web... build'),
    deploys: calls.filter(({ line }) => line.includes('cf deploy')),
  };
}

test('without --deploy every check runs, the build is stamped and nothing is released', async (t) => {
  const result = await release(t);

  assert.equal(result.code, 0, result.output);
  assert.equal(result.deploys.length, 0);
  assert.deepEqual(result.requests, [{ VITE_API_URL: STAGING_API_ORIGIN }, `${STAGING_WEB_ORIGIN}/build-info.json`]);
  assert.deepEqual(JSON.parse(readFileSync(path.join(result.root, 'apps/web/dist/build-info.json'), 'utf8')), {
    commit: HEAD,
    auth: 'better-auth',
    builtAt: '2026-12-24T00:00:00.000Z',
  });
  assert.ok(result.output.includes('VITE_TURNSTILE_SITE_KEY') && !result.output.includes(SECRET));
  assert.ok(!result.output.includes('WARNING'));
});

test('a missing Turnstile key is a warning, not a stop', async (t) => {
  for (const VITE_TURNSTILE_SITE_KEY of [undefined, ' ']) {
    const result = await release(t, [], { env: { VITE_TURNSTILE_SITE_KEY } });
    assert.equal(result.code, 0, result.output);
    assert.match(result.output, /WARNING: VITE_TURNSTILE_SITE_KEY is not set/);
  }
});

test('--deploy runs cf deploy ./dist --mode staging and drops target-override variables', async (t) => {
  const env = { CLOUDFLARE_ENV: 'production', WRANGLER_CI_OVERRIDE_NAME: 'writebuddy' };
  const { code, deploys } = await release(t, ['--deploy'], { env });

  assert.equal(code, 0);
  assert.equal(deploys.length, 1);
  assert.ok(deploys[0].line.endsWith('exec cf deploy ./dist --mode staging'));
  for (const name of Object.keys(env)) assert.ok(!(name in deploys[0].env), name);
  assert.equal(deploys[0].env.CF_SEND_TELEMETRY, 'false');
});

test('the first release needs --first-deploy', async (t) => {
  const result = await release(t, ['--first-deploy', '--deploy'], { fetchImpl: spaFallback });
  assert.equal(result.code, 0, result.output);
  assert.equal(result.deploys.length, 1);
});

const withWorker = (patch) => ({ worker: { ...STAGING_CONFIG.worker, ...patch } });
const bundle = (content) => ({ files: { ...PAGES, 'assets/app.js': `${STAGING_API_ORIGIN} ${content}` } });

/** [case, overrides, reason, whether the build may have run] */
for (const [name, over, reason, built = false] of [
  ['uncommitted changes', { gitStatus: [' M apps/web/index.html'] }, /uncommitted/],
  ['the production Worker', { config: withWorker({ name: 'write-buddy' }) }, /"write-buddy", expected "writebuddy-staging"/],
  ['a Worker whose name only starts the same', { config: withWorker({ name: 'writebuddy-staging-2' }) }, /expected/],
  ['no Worker name', { config: withWorker({ name: undefined }) }, /"unknown"/],
  ['a routes list', { config: withWorker({ routes: ['writebuddy.io.vn/*'] }) }, /must not contain routes/],
  ['a triggers list', { config: withWorker({ triggers: [{ pattern: 'writebuddy.io.vn/*' }] }) }, /must not contain routes/],
  ['a domains list', { config: withWorker({ domains: ['writebuddy.io.vn'] }) }, /must not contain routes/],
  ['pages in place of missing files', { config: withWorker({ assets: { notFoundHandling: 'single-page-application' } }) }, /404-page/],
  ['no API address', { env: { VITE_API_URL: ' ' } }, /not set/],
  ['the production API', { env: { VITE_API_URL: 'https://api.writebuddy.io.vn' } }, /points at api\.writebuddy\.io\.vn/],
  ['a host that only starts the same', { env: { VITE_API_URL: `${STAGING_API_ORIGIN}.example.com` } }, /expected exactly/],
  ['the Staging API without TLS', { env: { VITE_API_URL: STAGING_API_ORIGIN.replace('https', 'http') } }, /expected exactly/],
  ['an unreadable API address', { env: { VITE_API_URL: 'staging' } }, /not a valid URL/],
  ['source that still uses Clerk', { source: 'clerk' }, /Clerk/],
  ['an API with another kind of auth', { backendError: 'HTTP 404: this API has no Better Auth' }, /no Better Auth/],
  ['an unstamped release without --first-deploy', { fetchImpl: spaFallback }, /--first-deploy/],
  ['a release this branch does not contain', { ancestor: 1 }, /does not contain/],
  ['a release this clone does not know', { ancestor: 128 }, /git fetch/],
  ['Staging answering 503', { fetchImpl: answer(503, '') }, /HTTP 503/],
  ['Staging not answering', { fetchImpl: async () => { throw new TypeError('offline'); } }, /Could not read/],
  ['a stamp without a commit', { fetchImpl: answer(200, '{"commit":"main"}') }, /does not name a commit/],
  ['a failed build', { buildCode: 2 }, /exit code 2/, true],
  ['a build without index.html', { files: { 'assets/app.js': STAGING_API_ORIGIN } }, /no index\.html/, true],
  ['a build without 404.html', { files: { 'index.html': '', _redirects: '' } }, /no 404\.html/, true],
  ['a build without _redirects', { files: { 'index.html': '', '404.html': '' } }, /no _redirects/, true],
  ['a build that calls production', bundle('https://api.writebuddy.io.vn'), /"api\.writebuddy\.io\.vn" in assets/, true],
  ['a build that calls localhost', bundle('http://localhost:9201'), /"localhost:9201"/, true],
  ['a build that never calls Staging', { files: PAGES }, /never mentions/, true],
  ['a build that changes tracked files', { gitStatus: ['', ' M routeTree.gen.ts'] }, /uncommitted/, true],
]) {
  test(`stops on ${name}`, async (t) => {
    const result = await release(t, ['--deploy'], over);

    assert.equal(result.code, 1, result.output);
    assert.match(result.output, /STOPPED/);
    assert.match(result.output, reason);
    assert.equal(result.built, built);
    assert.equal(result.deploys.length, 0);
  });
}

test('reports a failed upload', async (t) => {
  const result = await release(t, ['--deploy'], { deployCode: 1 });
  assert.equal(result.code, 1);
  assert.match(result.output, /cf deploy failed/);
});

test('rejects an unknown argument before doing anything', async (t) => {
  const result = await release(t, ['--deploy', '--name=writebuddy']);
  assert.equal(result.code, 1);
  assert.deepEqual(result.calls, []);
});

test('--first-deploy does not skip the comparison when Staging names its commit', async (t) => {
  const result = await release(t, ['--first-deploy', '--deploy'], { ancestor: 1 });
  assert.equal(result.code, 1);
  assert.equal(result.deploys.length, 0);
});

test('the Staging config serves the app the way production does', () => {
  const staging = resolveWebWorkerConfig('staging').worker;
  const production = resolveWebWorkerConfig('production').worker;
  assert.equal(staging.name, STAGING_WORKER);
  assert.equal(production.name, 'write-buddy');
  assert.equal(staging.compatibilityDate, production.compatibilityDate);
  assert.equal(staging.assets.notFoundHandling, production.assets.notFoundHandling);
  assert.throws(() => resolveWebWorkerConfig(undefined), /requires --mode/);
});
