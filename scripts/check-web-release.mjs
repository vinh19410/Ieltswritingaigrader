#!/usr/bin/env node
/**
 * Waits until the web app that was just deployed answers steadily.
 *
 * A release takes a few seconds to reach all of Cloudflare. Until then one request
 * can get the new release and the next one the old, so a single good answer proves
 * nothing: every check has to pass several times in a row.
 *
 * Run without arguments, it checks Staging for the current commit and apps/web/dist.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

/** One plain and one parameter address: both need a rule in apps/web/public/_redirects. */
const PAGES = ['/', '/sign-in', '/shared/release-check'];
const MISSING_FILE = '/assets/release-check-missing.js';

/** The main JavaScript file that an index.html names. Its name changes with its content. */
export function readEntryPath(html, address = 'index.html') {
  const entry = /<script\b[^>]*\bsrc="(\/assets\/[^"]+\.js)"/.exec(html)?.[1];
  if (!entry) throw new Error(`${address}: the page names no main file.`);
  return entry;
}

/** Throws with the first reason why this is not the expected release. */
async function checkOnce({ origin, commit, entry, fetchImpl }) {
  const get = async (address) => {
    try {
      const response = await fetchImpl(`${origin}${address}`, {
        cache: 'no-store',
        // An open connection stays on one server, so later checks would prove nothing new.
        headers: { connection: 'close' },
        redirect: 'manual',
        signal: AbortSignal.timeout(10_000),
      });
      return { status: response.status, type: response.headers.get('content-type') ?? '', text: await response.text() };
    } catch (error) {
      throw new Error(`${address}: ${error.message}`);
    }
  };
  const [info, main, missing, ...pages] = await Promise.all(
    ['/build-info.json', entry, MISSING_FILE, ...PAGES].map(get),
  );

  if (info.status !== 200 || !info.type.includes('json') || JSON.parse(info.text).commit !== commit) {
    throw new Error(`build-info.json does not name ${commit}.`);
  }
  for (const [index, page] of pages.entries()) {
    if (page.status !== 200) throw new Error(`${PAGES[index]} answered ${page.status}.`);
    if (readEntryPath(page.text, PAGES[index]) !== entry) throw new Error(`${PAGES[index]} names another main file.`);
  }
  if (main.status !== 200 || !main.type.includes('javascript')) {
    throw new Error(`${entry} answered ${main.status} ${main.type}.`);
  }
  if (missing.status !== 404) throw new Error(`A missing file answered ${missing.status}, expected 404.`);
}

/** Resolves once `passes` checks in a row have passed; throws after `attempts` checks. */
export async function waitForWebRelease({
  origin,
  commit,
  entry,
  passes = 5,
  attempts = 40,
  fetchImpl = fetch,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  log = console.log,
}) {
  let passed = 0;
  let reason = '';
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    if (attempt > 1) await sleep(3_000);
    try {
      await checkOnce({ origin, commit, entry, fetchImpl });
      passed += 1;
      log(`[web-release] Check ${attempt}: passed ${passed}/${passes} in a row.`);
      if (passed === passes) return;
    } catch (error) {
      passed = 0;
      reason = error.message;
      log(`[web-release] Check ${attempt}: ${reason}`);
    }
  }
  throw new Error(`${origin} does not serve ${commit} steadily. ${reason}`.trim());
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const { STAGING_WEB_ORIGIN } = await import('./deploy-web-staging.mjs');
    const commit = process.env.GITHUB_SHA;
    if (!commit) throw new Error('GITHUB_SHA is not set.');
    const entry = readEntryPath(readFileSync(new URL('../apps/web/dist/index.html', import.meta.url), 'utf8'));
    await waitForWebRelease({ origin: STAGING_WEB_ORIGIN, commit, entry });
  } catch (error) {
    console.error(`::error::${error.message}`);
    process.exitCode = 1;
  }
}
