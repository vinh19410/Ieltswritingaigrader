import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT_WRANGLER_BIN = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '../../node_modules/.bin/wrangler',
);
const WORKER_WRANGLER_BIN = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '../../apps/api-worker/node_modules/.bin/wrangler',
);

export function resolveWranglerBin(explicitBin?: string): string {
  const trimmed = explicitBin?.trim();
  if (trimmed) return trimmed;
  if (existsSync(ROOT_WRANGLER_BIN)) return ROOT_WRANGLER_BIN;
  if (existsSync(WORKER_WRANGLER_BIN)) return WORKER_WRANGLER_BIN;
  return 'wrangler';
}

function appendCommonWranglerFlags(
  args: string[],
  wranglerConfig?: string,
  wranglerEnv?: string,
): string[] {
  if (wranglerConfig) args.push('--config', wranglerConfig);
  if (wranglerEnv) args.push('--env', wranglerEnv);
  return args;
}

export function buildWranglerFileArgs(
  database: string,
  filePath: string,
  remote: boolean,
  wranglerConfig?: string,
  wranglerEnv?: string,
): string[] {
  const args = [
    'd1',
    'execute',
    database,
    remote ? '--remote' : '--local',
    '--yes',
    `--file=${filePath}`,
  ];
  return appendCommonWranglerFlags(args, wranglerConfig, wranglerEnv);
}

export function buildWranglerCommandArgs(
  database: string,
  sql: string,
  remote: boolean,
  wranglerConfig?: string,
  wranglerEnv?: string,
): string[] {
  const args = [
    'd1',
    'execute',
    database,
    remote ? '--remote' : '--local',
    '--yes',
    '--json',
    '--command',
    sql,
  ];
  return appendCommonWranglerFlags(args, wranglerConfig, wranglerEnv);
}
