import { existsSync } from 'node:fs';
import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';

const authStatePath = path.resolve(
  process.env.PLAYWRIGHT_AUTH_STATE ?? '.playwright/auth/writebuddy-storage-state.json',
);
const storageState =
  process.env.PLAYWRIGHT_AUTH_STATE === 'none' || !existsSync(authStatePath) ? undefined : authStatePath;

export default defineConfig({
  testDir: './tests/e2e',
  testMatch: '**/*.spec.ts',
  fullyParallel: true,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:9000',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        storageState,
      },
    },
  ],
});
