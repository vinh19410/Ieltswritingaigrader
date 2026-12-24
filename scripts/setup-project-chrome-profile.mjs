#!/usr/bin/env node
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { stdin as input, stdout as output } from 'node:process';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { DEFAULT_AUTH_STATE_PATH, assertGitIgnored, writeAuthState } from './create-e2e-auth-state.mjs';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const defaultProfileDir = path.join(projectRoot, '.playwright', 'chrome-profile', 'writebuddy');

const args = parseArgs(process.argv.slice(2));

if (args.help) {
  printHelp();
  process.exit(0);
}

const baseURL = args.url ?? process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:9000';
const profileDir = path.resolve(
  projectRoot,
  args['profile-dir'] ?? process.env.PLAYWRIGHT_CHROME_PROFILE_DIR ?? defaultProfileDir,
);
const storageStatePath = path.resolve(
  projectRoot,
  args['storage-state'] ?? process.env.PLAYWRIGHT_AUTH_STATE ?? DEFAULT_AUTH_STATE_PATH,
);
const headless = Boolean(args.headless) || process.env.CI === 'true' || process.env.PLAYWRIGHT_HEADLESS === '1';
const waitForUser = !args['no-wait'] && !headless && input.isTTY;

// The saved state holds the session token.
await assertGitIgnored(storageStatePath);
await mkdir(profileDir, { recursive: true });

console.log('[profile] launching project Chrome profile');
console.log(`[profile] dir: ${path.relative(projectRoot, profileDir)}`);
console.log(`[profile] url: ${baseURL}`);

const context = await chromium.launchPersistentContext(profileDir, {
  baseURL,
  channel: 'chrome',
  headless,
  viewport: { width: 1440, height: 900 },
});

try {
  const page = context.pages()[0] ?? await context.newPage();
  await page.goto(baseURL, { waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {});

  if (waitForUser) {
    console.log('[profile] sign in or adjust browser state, then press Enter here to save it.');
    const rl = createInterface({ input, output });
    await rl.question('');
    rl.close();
  }

  await writeAuthState(storageStatePath, await context.storageState());
  console.log(`[profile] saved auth state: ${path.relative(projectRoot, storageStatePath)}`);
} finally {
  await context.close();
}

function parseArgs(argv) {
  const parsed = {};
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (!arg.startsWith('--')) {
      continue;
    }

    const [rawKey, inlineValue] = arg.slice(2).split('=', 2);
    const key = rawKey.trim();
    if (['headless', 'no-wait', 'help'].includes(key)) {
      parsed[key] = true;
      continue;
    }

    parsed[key] = inlineValue ?? argv[index + 1];
    if (inlineValue === undefined) {
      index += 1;
    }
  }
  return parsed;
}

function printHelp() {
  console.log(`Usage: node scripts/setup-project-chrome-profile.mjs [options]

Options:
  --url <url>                 URL to open before saving state
  --profile-dir <path>        Project Chrome user-data-dir
  --storage-state <path>      Playwright storage state output (must be git-ignored)
  --headless                  Run Chrome headless
  --no-wait                   Save state immediately
  --help                      Show this help
`);
}
