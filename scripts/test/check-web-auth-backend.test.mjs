import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import {
  PRODUCTION_BRANCH_ONLY_FLAG,
  assertWebAuthBackend,
  isProductionBranchBuild,
  runGuard,
} from '../check-web-auth-backend.mjs';

const SCRIPT = fileURLToPath(new URL('../check-web-auth-backend.mjs', import.meta.url));
const FAST = { timeoutMs: 5_000, retryDelayMs: 1, log: () => {}, logError: () => {} };
const SHORT_TIMEOUT = { ...FAST, timeoutMs: 200 };

const json = (status, body, headers = {}) => (_req, res) => {
  res.writeHead(status, { 'content-type': 'application/json', ...headers });
  res.end(JSON.stringify(body));
};
const html = (status) => (_req, res) => {
  res.writeHead(status, { 'content-type': 'text/html' });
  res.end('<!DOCTYPE html><title>WriteBuddy</title>');
};
const betterAuth = json(200, { ok: true });
/** The answer of api.writebuddy.io.vn on 2026-12-24. */
const clerkApi = json(404, {
  ok: false,
  message: 'Cannot GET /api/auth/ok',
  error: 'Not Found',
  statusCode: 404,
});
const maintenance = json(503, { maintenance: true }, { 'x-writebuddy-maintenance': '1' });

async function startApi(t, handler) {
  const paths = [];
  const server = createServer((req, res) => {
    paths.push(req.url);
    handler(req, res);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  return { url: `http://127.0.0.1:${server.address().port}`, paths };
}

function runCli(args, env) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [SCRIPT, ...args], { env: { PATH: process.env.PATH, ...env } });
    let output = '';
    child.stdout.on('data', (chunk) => (output += chunk));
    child.stderr.on('data', (chunk) => (output += chunk));
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, output }));
  });
}

test('passes when the API serves Better Auth', async (t) => {
  const api = await startApi(t, betterAuth);
  await assertWebAuthBackend({ VITE_API_URL: `${api.url}/` }, FAST);
  assert.deepEqual(api.paths, ['/api/auth/ok']);
});

test('blocks the legacy Clerk API without retrying', async (t) => {
  const api = await startApi(t, clerkApi);
  await assert.rejects(assertWebAuthBackend({ VITE_API_URL: api.url }, FAST), /404.*Clerk/);
  assert.equal(api.paths.length, 1);
});

for (const [name, handler, reason] of [
  ['an HTML page with status 200', html(200), /not JSON/],
  ['JSON with ok: false', json(200, { ok: false }), /not \{"ok":true\}/],
  ['JSON with ok as a string', json(200, { ok: 'true' }), /not \{"ok":true\}/],
  ['JSON null', json(200, null), /not \{"ok":true\}/],
  ['{"ok":true} with another status', json(201, { ok: true }), /HTTP 201/],
  ['a redirect', (_req, res) => res.writeHead(302, { location: '/elsewhere' }).end(), /HTTP 302/],
]) {
  test(`blocks ${name}`, async (t) => {
    const api = await startApi(t, handler);
    await assert.rejects(assertWebAuthBackend({ VITE_API_URL: api.url }, FAST), reason);
  });
}

for (const status of [429, 500, 503]) {
  test(`blocks HTTP ${status} after three attempts`, async (t) => {
    const api = await startApi(t, json(status, { ok: true }));
    await assert.rejects(assertWebAuthBackend({ VITE_API_URL: api.url }, FAST), new RegExp(`HTTP ${status}`));
    assert.equal(api.paths.length, 3);
  });
}

test('passes when the API recovers before the last attempt', async (t) => {
  let calls = 0;
  const api = await startApi(t, (req, res) => {
    calls += 1;
    (calls < 3 ? json(502, {}) : betterAuth)(req, res);
  });
  await assertWebAuthBackend({ VITE_API_URL: api.url }, FAST);
  assert.equal(calls, 3);
});

test('blocks an API that never answers', async (t) => {
  const api = await startApi(t, () => {});
  await assert.rejects(assertWebAuthBackend({ VITE_API_URL: api.url }, SHORT_TIMEOUT), /within 200 ms/);
  assert.equal(api.paths.length, 3);
});

test('blocks an API that sends headers and then stalls', async (t) => {
  const api = await startApi(t, (_req, res) => {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.write('{"ok":');
  });
  await assert.rejects(assertWebAuthBackend({ VITE_API_URL: api.url }, SHORT_TIMEOUT), /within 200 ms/);
});

test('blocks an API that refuses connections', async () => {
  const server = createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  await new Promise((resolve) => server.close(resolve));
  await assert.rejects(assertWebAuthBackend({ VITE_API_URL: `http://127.0.0.1:${port}` }, FAST), /ECONNREFUSED/);
});

test('blocks a missing or unusable VITE_API_URL', async () => {
  await assert.rejects(assertWebAuthBackend({}, FAST), /VITE_API_URL is not set/);
  await assert.rejects(assertWebAuthBackend({ VITE_API_URL: '  ' }, FAST), /VITE_API_URL is not set/);
  await assert.rejects(assertWebAuthBackend({ VITE_API_URL: 'api.example' }, FAST), /not a valid URL/);
  await assert.rejects(assertWebAuthBackend({ VITE_API_URL: 'ftp://api.example' }, FAST), /must start with/);
});

test('never repeats credentials from a URL', async () => {
  await assert.rejects(
    assertWebAuthBackend({ VITE_API_URL: 'https://user:hunter2@api.example' }, FAST),
    (error) => /credentials/.test(error.message) && !error.message.includes('hunter2'),
  );
});

test('during maintenance, asks the host in WEB_AUTH_GUARD_API_URL', async (t) => {
  const target = await startApi(t, maintenance);
  const worker = await startApi(t, betterAuth);
  const lines = [];
  await assertWebAuthBackend(
    { VITE_API_URL: target.url, WEB_AUTH_GUARD_API_URL: worker.url },
    { ...FAST, log: (line) => lines.push(line) },
  );
  assert.equal(worker.paths.length, 1);
  assert.match(lines.join('\n'), new RegExp(`WEB_AUTH_GUARD_API_URL=${worker.url}`));
  assert.match(lines.join('\n'), /ACTIVE_BACKEND = "hono"/);
});

test('during maintenance, blocks without a direct host or when that host is not Better Auth', async (t) => {
  const target = await startApi(t, maintenance);
  const legacy = await startApi(t, clerkApi);
  await assert.rejects(assertWebAuthBackend({ VITE_API_URL: target.url }, FAST), /in maintenance/);
  await assert.rejects(
    assertWebAuthBackend({ VITE_API_URL: target.url, WEB_AUTH_GUARD_API_URL: legacy.url }, FAST),
    /404/,
  );
});

test('WEB_AUTH_GUARD_API_URL cannot hide a Clerk API', async (t) => {
  const target = await startApi(t, clerkApi);
  const worker = await startApi(t, betterAuth);
  await assert.rejects(
    assertWebAuthBackend({ VITE_API_URL: target.url, WEB_AUTH_GUARD_API_URL: worker.url }, FAST),
    /404/,
  );
  assert.equal(worker.paths.length, 0);
});

test('recognises production builds from either Cloudflare branch variable', () => {
  assert.equal(isProductionBranchBuild({ CF_PAGES_BRANCH: 'main' }), true);
  assert.equal(isProductionBranchBuild({ WORKERS_CI_BRANCH: 'main' }), true);
  assert.equal(isProductionBranchBuild({ CF_PAGES_BRANCH: 'develop', WORKERS_CI_BRANCH: 'main' }), true);
  assert.equal(isProductionBranchBuild({ CF_PAGES_BRANCH: 'develop' }), false);
  assert.equal(isProductionBranchBuild({ WORKERS_CI_BRANCH: 'feat/main' }), false);
  assert.equal(isProductionBranchBuild({}), false);
});

test('rejects unknown arguments instead of skipping the check', async () => {
  assert.equal(await runGuard(['--production-only'], {}, FAST), 1);
});

test('command line: main is checked, other branches and local builds are not', async (t) => {
  const legacy = await startApi(t, clerkApi);
  const current = await startApi(t, betterAuth);

  for (const variable of ['CF_PAGES_BRANCH', 'WORKERS_CI_BRANCH']) {
    const blocked = await runCli([PRODUCTION_BRANCH_ONLY_FLAG], { [variable]: 'main', VITE_API_URL: legacy.url });
    assert.equal(blocked.code, 1, blocked.output);
    assert.match(blocked.output, /BLOCKED/);
    assert.match(blocked.output, /What to do/);

    const passed = await runCli([PRODUCTION_BRANCH_ONLY_FLAG], { [variable]: 'main', VITE_API_URL: current.url });
    assert.equal(passed.code, 0, passed.output);
  }

  const callsBefore = legacy.paths.length;
  for (const env of [{ CF_PAGES_BRANCH: 'develop' }, { WORKERS_CI_BRANCH: 'feat/better-auth' }, {}]) {
    const skipped = await runCli([PRODUCTION_BRANCH_ONLY_FLAG], { ...env, VITE_API_URL: legacy.url });
    assert.equal(skipped.code, 0, skipped.output);
  }
  assert.equal(legacy.paths.length, callsBefore);
});

test('command line: without the flag, the check runs on any branch', async (t) => {
  const legacy = await startApi(t, clerkApi);
  assert.equal((await runCli([], { VITE_API_URL: legacy.url })).code, 1);
});

test('package scripts run the guard before anything is built', () => {
  const readScripts = (file) => JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8')).scripts;
  const root = readScripts('../../package.json');
  const web = readScripts('../../apps/web/package.json');
  const guard = 'scripts/check-web-auth-backend.mjs';

  assert.ok(root['deploy:web'].startsWith(`node ${guard} && `), root['deploy:web']);
  // Turborepo may replay a cached web build without running its guard, for instance after
  // the API went back to Clerk, so the root build checks as well.
  assert.ok(root.build.startsWith(`node ${guard} ${PRODUCTION_BRANCH_ONLY_FLAG} && `), root.build);
  assert.ok(web.build.startsWith(`node ../../${guard} ${PRODUCTION_BRANCH_ONLY_FLAG} && `), web.build);
});

test('Turborepo passes the guard variables to the web build', () => {
  const { tasks } = JSON.parse(readFileSync(new URL('../../turbo.json', import.meta.url), 'utf8'));
  const { env, ...webBuild } = tasks['@writebuddy/web#build'];

  assert.deepEqual(env, ['CF_PAGES_BRANCH', 'WORKERS_CI_BRANCH', 'WEB_AUTH_GUARD_API_URL']);
  // A package task replaces the shared one instead of extending it.
  assert.deepEqual(webBuild, tasks.build);
});
