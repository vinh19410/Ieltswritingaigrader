#!/usr/bin/env node
/**
 * Release guard: stops a production web build while the production API does not
 * serve Better Auth. The web app only knows Better Auth sessions, so releasing
 * it against the legacy Clerk API would lock every user out.
 *
 * Anything other than a clear "yes" from the API blocks the release.
 */
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const PRODUCTION_BRANCH = 'main';
/** Set by Cloudflare Pages and Workers Builds. */
const BRANCH_VARIABLES = ['CF_PAGES_BRANCH', 'WORKERS_CI_BRANCH'];
const AUTH_HEALTH_PATH = '/api/auth/ok';
const MAINTENANCE_HEADER = 'x-writebuddy-maintenance';

export const PRODUCTION_BRANCH_ONLY_FLAG = '--production-branch-only';

const DEFAULT_ATTEMPTS = 3;
const DEFAULT_TIMEOUT_MS = 10_000;
const DEFAULT_RETRY_DELAY_MS = 1_000;

export function isProductionBranchBuild(env) {
  return BRANCH_VARIABLES.some((name) => env[name]?.trim() === PRODUCTION_BRANCH);
}

function parseApiUrl(name, value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${name} is not a valid URL.`);
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error(`${name} must start with https:// or http://.`);
  }
  if (url.username || url.password || url.search || url.hash) {
    throw new Error(`${name} must not contain credentials, a query or a fragment.`);
  }
  return `${url.origin}${url.pathname.replace(/\/+$/, '')}`;
}

function describeNetworkError(error, timeoutMs) {
  if (error?.name === 'TimeoutError') return `no complete answer within ${timeoutMs} ms`;
  return `request failed (${error?.cause?.code ?? error?.code ?? error?.name ?? 'unknown error'})`;
}

/** One request. `kind` is `better-auth`, `maintenance`, `unavailable` (worth retrying) or `refused`. */
async function probeOnce(url, timeoutMs) {
  try {
    const response = await fetch(url, {
      headers: { accept: 'application/json' },
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
    });
    // Read the body here so that the timeout covers it too.
    const text = await response.text();
    const { status } = response;

    if (response.headers.get(MAINTENANCE_HEADER) === '1') {
      return { kind: 'maintenance', reason: `HTTP ${status} from the maintenance page` };
    }
    if (status === 429 || status >= 500) return { kind: 'unavailable', reason: `HTTP ${status}` };
    if (status === 404) {
      return { kind: 'refused', reason: 'HTTP 404: this API has no Better Auth, it is still the Clerk version' };
    }
    if (status !== 200) return { kind: 'refused', reason: `HTTP ${status}, expected 200` };

    let body;
    try {
      body = JSON.parse(text);
    } catch {
      return { kind: 'refused', reason: 'HTTP 200, but the body is not JSON' };
    }
    if (body?.ok !== true) return { kind: 'refused', reason: 'HTTP 200, but the JSON is not {"ok":true}' };
    return { kind: 'better-auth', reason: 'HTTP 200 {"ok":true}' };
  } catch (error) {
    return { kind: 'unavailable', reason: describeNetworkError(error, timeoutMs) };
  }
}

async function probe(apiUrl, { attempts, timeoutMs, retryDelayMs, log }) {
  const url = `${apiUrl}${AUTH_HEALTH_PATH}`;
  let result;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    if (attempt > 1) await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
    result = await probeOnce(url, timeoutMs);
    log(`[auth-guard] GET ${url} (${attempt}/${attempts}): ${result.reason}`);
    if (result.kind !== 'unavailable') break;
  }
  return result;
}

/**
 * Resolves when the API that the web build will call serves Better Auth, and
 * throws with the reason otherwise.
 *
 * During maintenance the public host answers 503 for every auth path. Only then
 * may WEB_AUTH_GUARD_API_URL name the new API's own host to ask instead. A value
 * left behind after the cutover therefore cannot hide a Clerk API.
 */
export async function assertWebAuthBackend(
  env,
  {
    attempts = DEFAULT_ATTEMPTS,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    retryDelayMs = DEFAULT_RETRY_DELAY_MS,
    log = console.log,
  } = {},
) {
  if (!env.VITE_API_URL?.trim()) {
    throw new Error('VITE_API_URL is not set, so the web app would call localhost.');
  }
  const options = { attempts, timeoutMs, retryDelayMs, log };
  const apiUrl = parseApiUrl('VITE_API_URL', env.VITE_API_URL.trim());
  const target = await probe(apiUrl, options);
  if (target.kind === 'better-auth') return;
  if (target.kind !== 'maintenance') throw new Error(`${apiUrl}: ${target.reason}.`);

  const directValue = env.WEB_AUTH_GUARD_API_URL?.trim();
  if (!directValue) {
    throw new Error(
      `${apiUrl} is in maintenance, so its API cannot be checked. ` +
        "Set WEB_AUTH_GUARD_API_URL to the new API Worker's own host.",
    );
  }
  const directUrl = parseApiUrl('WEB_AUTH_GUARD_API_URL', directValue);
  log(`[auth-guard] ${apiUrl} is in maintenance; checking WEB_AUTH_GUARD_API_URL=${directUrl} instead.`);
  const direct = await probe(directUrl, options);
  if (direct.kind !== 'better-auth') throw new Error(`${directUrl}: ${direct.reason}.`);
  log(`[auth-guard] WARNING: this does not prove that ${apiUrl} routes to ${directUrl}. Confirm ACTIVE_BACKEND = "hono".`);
}

/** Returns the process exit code. */
export async function runGuard(argv, env, options = {}) {
  const { log = console.log, logError = console.error } = options;
  const unknown = argv.filter((arg) => arg !== PRODUCTION_BRANCH_ONLY_FLAG);
  if (unknown.length > 0) {
    logError(`[auth-guard] Unknown argument: ${unknown.join(' ')}`);
    return 1;
  }
  if (argv.includes(PRODUCTION_BRANCH_ONLY_FLAG) && !isProductionBranchBuild(env)) return 0;

  try {
    await assertWebAuthBackend(env, options);
  } catch (error) {
    logError(`[auth-guard] BLOCKED: ${error.message}`);
    logError('[auth-guard] This web version signs users in with Better Auth; releasing it now would break sign-in.');
    logError('[auth-guard] What to do: switch the production API to the Better Auth Worker first, check that');
    logError(`[auth-guard] <VITE_API_URL>${AUTH_HEALTH_PATH} returns {"ok":true}, then run this again.`);
    logError('[auth-guard] See docs/cloudflare-migration-maintenance-runbook.md.');
    return 1;
  }
  log('[auth-guard] OK: the API serves Better Auth.');
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await runGuard(process.argv.slice(2), process.env);
}
