import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { basename, join } from 'node:path';

export type CommandExecutor = (cmd: string, args: string[]) => Promise<void> | void;

export interface LoadD1Options {
  sqlDir: string;
  database: string;
  remote: boolean;
  resumeFrom?: string;
  dryRun?: boolean;
  wranglerBin?: string;
  wranglerConfig?: string;
  executor?: CommandExecutor;
}

export interface LoadD1Result {
  executed: string[];
  skipped: string[];
  dryRun: boolean;
}

function compareBinary(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function listOrderedSqlChunks(sqlDir: string): string[] {
  return readdirSync(sqlDir)
    .filter((entry) => entry.endsWith('.sql'))
    .sort(compareBinary);
}

function defaultWranglerExecutor(cmd: string, args: string[]): void {
  execFileSync(cmd, args, { stdio: 'inherit' });
}

export function buildWranglerFileArgs(
  database: string,
  filePath: string,
  remote: boolean,
  wranglerConfig?: string,
): string[] {
  const args = [
    'd1',
    'execute',
    database,
    remote ? '--remote' : '--local',
    '--yes',
    `--file=${filePath}`,
  ];
  if (wranglerConfig) args.push('--config', wranglerConfig);
  return args;
}

export async function loadSqlChunksToD1(options: LoadD1Options): Promise<LoadD1Result> {
  if (!options.database.trim()) {
    throw new Error('database name is required for D1 loading');
  }
  const files = listOrderedSqlChunks(options.sqlDir);
  if (files.length === 0) {
    throw new Error(`No .sql files found in ${options.sqlDir}`);
  }

  let startIndex = 0;
  if (options.resumeFrom) {
    const targetName = basename(options.resumeFrom);
    startIndex = files.indexOf(targetName);
    if (startIndex === -1) {
      throw new Error(
        `--resume-from file "${targetName}" not found in ${options.sqlDir} (available: ${files.join(', ')})`,
      );
    }
  }

  const skipped = files.slice(0, startIndex);
  const toExecute = files.slice(startIndex);
  const bin = options.wranglerBin ?? 'wrangler';
  const executor = options.executor ?? defaultWranglerExecutor;
  const executed: string[] = [];

  for (const filename of toExecute) {
    const filePath = join(options.sqlDir, filename);
    const args = buildWranglerFileArgs(
      options.database,
      filePath,
      options.remote,
      options.wranglerConfig,
    );
    if (!options.dryRun) {
      await executor(bin, args);
    }
    executed.push(filename);
  }

  return {
    executed,
    skipped,
    dryRun: Boolean(options.dryRun),
  };
}
