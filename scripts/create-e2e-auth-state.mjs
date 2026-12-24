#!/usr/bin/env node
/**
 * Signs a test account in through the API and saves the session as a Playwright
 * storage state. Never prints the email, the password or the token.
 */
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DEFAULT_AUTH_STATE_PATH = path.join(
  projectRoot,
  '.playwright',
  'auth',
  'writebuddy-storage-state.json',
);

/** Same key as AUTH_TOKEN_STORAGE_KEY in apps/web/src/app/auth/auth-token-store.ts. */
const TOKEN_STORAGE_KEY = 'wb_auth_token';
const SIGN_IN_TIMEOUT_MS = 30_000;
const PRODUCTION_DOMAINS = ['writebuddy.io.vn', 'writebuddy.vn'];
/** The production web and API Workers are also reachable at <name>.<account>.workers.dev. */
const PRODUCTION_WORKER_HOST = /^(?:write-buddy|writebuddy-api-worker)\.[^.]+\.workers\.dev$/;
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

function isProductionHost(hostname) {
  const host = hostname.replace(/\.$/, '');
  return (
    PRODUCTION_WORKER_HOST.test(host) ||
    PRODUCTION_DOMAINS.some((domain) => host === domain || host.endsWith(`.${domain}`))
  );
}

function parseTestUrl(name, value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${name} is not a valid URL.`);
  }
  if (isProductionHost(url.hostname)) {
    throw new Error(`${name} points to production (${url.hostname}). Use Staging or a local server.`);
  }
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && LOCAL_HOSTS.has(url.hostname))) {
    throw new Error(`${name} must use https:// unless it is a local server.`);
  }
  if (url.username || url.password || url.search || url.hash) {
    throw new Error(`${name} must not contain credentials, a query or a fragment.`);
  }
  return url;
}

export function readE2eConfig(env) {
  const names = ['E2E_API_URL', 'E2E_WEB_ORIGIN', 'E2E_USER_EMAIL', 'E2E_USER_PASSWORD'];
  const missing = names.filter((name) => !env[name]?.trim());
  if (missing.length > 0) throw new Error(`Missing environment variables: ${missing.join(', ')}.`);

  const apiUrl = parseTestUrl('E2E_API_URL', env.E2E_API_URL.trim());
  const webUrl = parseTestUrl('E2E_WEB_ORIGIN', env.E2E_WEB_ORIGIN.trim());
  return {
    apiUrl: `${apiUrl.origin}${apiUrl.pathname.replace(/\/+$/, '')}`,
    webOrigin: webUrl.origin,
    email: env.E2E_USER_EMAIL.trim(),
    password: env.E2E_USER_PASSWORD,
  };
}

/** Returns the session token. Error messages carry only the status and the API's error code. */
export async function signIn({ apiUrl, webOrigin, email, password }) {
  let response;
  let body;
  try {
    response = await fetch(`${apiUrl}/api/auth/sign-in/email`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: webOrigin },
      body: JSON.stringify({ email, password }),
      // Following a redirect could send the password to another host.
      redirect: 'manual',
      signal: AbortSignal.timeout(SIGN_IN_TIMEOUT_MS),
    });
    body = await response.json().catch(() => null);
  } catch (error) {
    throw new Error(`Could not reach the API (${error?.cause?.code ?? error?.name ?? 'unknown error'}).`);
  }
  if (response.status !== 200) {
    const code = typeof body?.code === 'string' && /^[A-Z_]{1,64}$/.test(body.code) ? ` ${body.code}` : '';
    throw new Error(`Sign-in failed: HTTP ${response.status}${code}.`);
  }
  const token = response.headers.get('set-auth-token');
  if (!token) throw new Error('Sign-in answered 200 without a session token. Is this the Better Auth API?');
  return token;
}

export function buildAuthState(webOrigin, token) {
  return {
    cookies: [],
    origins: [{ origin: webOrigin, localStorage: [{ name: TOKEN_STORAGE_KEY, value: token }] }],
  };
}

/** Throws unless git ignores this path, so that a session can never be committed. */
export async function assertGitIgnored(filePath) {
  try {
    await promisify(execFile)('git', ['check-ignore', '--quiet', '--', filePath], { cwd: projectRoot });
  } catch {
    throw new Error(`${filePath} is not ignored by git. Save sessions under .playwright/auth/.`);
  }
}

/** Saves a storage state that only the current user can read. */
export async function writeAuthState(filePath, state) {
  await assertGitIgnored(filePath);
  await mkdir(path.dirname(filePath), { recursive: true });
  // A new file, then a rename: an older file with wider permissions never holds the token.
  const temporaryPath = `${filePath}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporaryPath, JSON.stringify(state, null, 2), { mode: 0o600, flag: 'wx' });
    await rename(temporaryPath, filePath);
  } catch (error) {
    await rm(temporaryPath, { force: true });
    throw error;
  }
}

async function main() {
  const config = readE2eConfig(process.env);
  await assertGitIgnored(DEFAULT_AUTH_STATE_PATH);
  console.log(`[e2e-auth] signing in at ${config.apiUrl} for ${config.webOrigin}`);
  const token = await signIn(config);
  await writeAuthState(DEFAULT_AUTH_STATE_PATH, buildAuthState(config.webOrigin, token));
  console.log(`[e2e-auth] saved session: ${path.relative(projectRoot, DEFAULT_AUTH_STATE_PATH)}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    await main();
  } catch (error) {
    console.error(`[e2e-auth] ${error.message}`);
    process.exitCode = 1;
  }
}
