import assert from 'node:assert/strict';
import { chmod, mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { test } from 'node:test';
import {
  DEFAULT_AUTH_STATE_PATH,
  assertGitIgnored,
  buildAuthState,
  readE2eConfig,
  signIn,
  writeAuthState,
} from '../create-e2e-auth-state.mjs';

const ENV = {
  E2E_API_URL: 'https://api-staging.example.workers.dev/',
  E2E_WEB_ORIGIN: 'https://writebuddy-staging.example.workers.dev/',
  E2E_USER_EMAIL: 'e2e@example.test',
  E2E_USER_PASSWORD: ' pass word ',
};
const PLAYWRIGHT_DIR = path.dirname(path.dirname(DEFAULT_AUTH_STATE_PATH));

async function startApi(t, handler) {
  const requests = [];
  const server = createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    requests.push({ url: req.url, headers: req.headers, body });
    handler(req, res);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const url = `http://127.0.0.1:${server.address().port}`;
  return { requests, config: { apiUrl: url, webOrigin: 'http://localhost:9000', email: 'e2e@example.test', password: 'hunter2-secret' } };
}

test('reads the configuration and keeps the password exactly as given', () => {
  assert.deepEqual(readE2eConfig(ENV), {
    apiUrl: 'https://api-staging.example.workers.dev',
    webOrigin: 'https://writebuddy-staging.example.workers.dev',
    email: 'e2e@example.test',
    password: ' pass word ',
  });
});

test('names the missing variables', () => {
  assert.throws(() => readE2eConfig({ ...ENV, E2E_USER_EMAIL: '', E2E_USER_PASSWORD: undefined }), /E2E_USER_EMAIL, E2E_USER_PASSWORD/);
});

test('refuses production hosts', () => {
  for (const host of [
    'writebuddy.io.vn',
    'api.writebuddy.io.vn',
    'API.WriteBuddy.io.vn.',
    'app.writebuddy.vn',
    'write-buddy.example.workers.dev',
    'writebuddy-api-worker.example.workers.dev',
  ]) {
    assert.throws(() => readE2eConfig({ ...ENV, E2E_API_URL: `https://${host}` }), /production/, host);
    assert.throws(() => readE2eConfig({ ...ENV, E2E_WEB_ORIGIN: `https://${host}` }), /production/, host);
  }
});

test('accepts the Staging API Worker', () => {
  const url = 'https://writebuddy-api-worker-staging.example.workers.dev';
  assert.equal(readE2eConfig({ ...ENV, E2E_API_URL: url }).apiUrl, url);
});

test('refuses plain http except for local servers', () => {
  assert.throws(() => readE2eConfig({ ...ENV, E2E_API_URL: 'http://staging.example' }), /https/);
  assert.equal(readE2eConfig({ ...ENV, E2E_API_URL: 'http://localhost:9001' }).apiUrl, 'http://localhost:9001');
});

test('signs in and returns the token from the response header', async (t) => {
  const { config, requests } = await startApi(t, (_req, res) => {
    res.writeHead(200, { 'content-type': 'application/json', 'set-auth-token': 'signed.token' });
    res.end('{"token":"unsigned"}');
  });
  assert.equal(await signIn(config), 'signed.token');
  assert.equal(requests[0].url, '/api/auth/sign-in/email');
  assert.equal(requests[0].headers.origin, 'http://localhost:9000');
  assert.deepEqual(JSON.parse(requests[0].body), { email: config.email, password: config.password });
});

test('a failed sign-in reports only the status and the error code', async (t) => {
  const { config } = await startApi(t, (_req, res) => {
    res.writeHead(401, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ code: 'INVALID_EMAIL_OR_PASSWORD', message: 'hunter2-secret for e2e@example.test' }));
  });
  await assert.rejects(signIn(config), { message: 'Sign-in failed: HTTP 401 INVALID_EMAIL_OR_PASSWORD.' });
});

test('does not follow redirects and does not accept an answer without a token', async (t) => {
  const redirecting = await startApi(t, (_req, res) => res.writeHead(307, { location: '/elsewhere' }).end());
  await assert.rejects(signIn(redirecting.config), /HTTP 307/);
  assert.equal(redirecting.requests.length, 1);

  const tokenless = await startApi(t, (_req, res) => res.writeHead(200).end('<html></html>'));
  await assert.rejects(signIn(tokenless.config), /without a session token/);
});

test('stores the token under the key the web app reads', async () => {
  const source = await readFile(new URL('../../apps/web/src/app/auth/auth-token-store.ts', import.meta.url), 'utf8');
  const [, webKey] = source.match(/AUTH_TOKEN_STORAGE_KEY = "([^"]+)"/);
  assert.deepEqual(buildAuthState('http://localhost:9000', 'signed.token'), {
    cookies: [],
    origins: [{ origin: 'http://localhost:9000', localStorage: [{ name: webKey, value: 'signed.token' }] }],
  });
});

test('writes only to paths git ignores', async () => {
  await assertGitIgnored(DEFAULT_AUTH_STATE_PATH);
  for (const file of ['auth-state.json', '/tmp/auth-state.json']) {
    await assert.rejects(writeAuthState(path.resolve(PLAYWRIGHT_DIR, '..', file), {}), /not ignored by git/);
  }
});

test('replaces a readable file with one only the owner can read', async (t) => {
  await mkdir(PLAYWRIGHT_DIR, { recursive: true });
  const directory = await mkdtemp(path.join(PLAYWRIGHT_DIR, 'auth-test-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const file = path.join(directory, 'state.json');
  await writeFile(file, 'old');
  await chmod(file, 0o644);

  await writeAuthState(file, buildAuthState('http://localhost:9000', 'signed.token'));

  assert.equal((await stat(file)).mode & 0o777, 0o600);
  assert.equal(JSON.parse(await readFile(file, 'utf8')).origins.length, 1);
  assert.deepEqual(await readdir(directory), ['state.json']);
});
