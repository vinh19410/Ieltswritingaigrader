import { defineConfig, devices } from '@playwright/test';
import { readE2eConfig } from './scripts/create-e2e-auth-state.mjs';
import { STAGING_API_ORIGIN, STAGING_WEB_ORIGIN } from './scripts/deploy-web-staging.mjs';

// Stops here when the test account is missing or an address points to production.
const { webOrigin } = readE2eConfig({
  E2E_API_URL: STAGING_API_ORIGIN,
  E2E_WEB_ORIGIN: STAGING_WEB_ORIGIN,
  ...process.env,
});

/** Runs against the deployed Staging apps. Nothing is mocked, so grading spends a real AI call. */
export default defineConfig({
  testDir: './tests/staging',
  forbidOnly: Boolean(process.env.CI),
  workers: 1, // one test account
  reporter: 'list',
  timeout: 60_000,
  expect: { timeout: 20_000 },
  use: {
    ...devices['Desktop Chrome'],
    viewport: { width: 1440, height: 900 },
    baseURL: webOrigin,
    // Both would hold the account's email, and a trace its password and session too.
    trace: 'off',
    screenshot: 'off',
  },
});
