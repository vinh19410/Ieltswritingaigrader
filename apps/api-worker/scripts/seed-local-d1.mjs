#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const LOCAL_D1_ID = '11111111-1111-4111-8111-111111111111';
const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const sql = readFileSync(path.join(scriptDir, 'seed-local-d1.sql'), 'utf8');

const result = spawnSync(
  'pnpm',
  ['exec', 'cf', 'd1', 'raw', LOCAL_D1_ID, '--local', `--sql=${sql}`],
  {
    cwd: path.resolve(scriptDir, '..'),
    stdio: 'inherit',
  },
);

if (result.error) {
  console.error(`[seed-local-d1] Failed to run cf: ${result.error.message}`);
  process.exit(1);
}
process.exit(result.status ?? 1);
