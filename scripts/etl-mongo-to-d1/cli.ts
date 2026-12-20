import { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';
import {
  readQuestionsFromFile,
  readQuestionsFromMongo,
  transformQuestionsDataset,
} from './extract-transform.ts';
import { loadSqlChunksToD1 } from './load-d1.ts';
import { assertPreflightPassed, runPreflightChecks } from './preflight-bson-size.ts';
import {
  BUCKET_SIZE,
  createSqliteReconcileTarget,
  createWranglerReconcileTarget,
  reconcileDataset,
} from './reconcile-3tier.ts';
import { DEFAULT_CHUNK_CAP_BYTES, emitSqlChunks } from './sql-emitter.ts';
import type { QuestionsEtlDataset } from './types.ts';

type CommandName = 'preflight' | 'emit' | 'load' | 'reconcile' | 'run';

export interface CliArgs {
  command: CommandName;
  input?: string;
  mongoUri?: string;
  db?: string;
  collection: string;
  outDir: string;
  offloadDir?: string;
  chunkCap: number;
  database?: string;
  remote: boolean;
  resumeFrom?: string;
  dryRun: boolean;
  seedIso?: string;
  bucketSize: number;
  sqliteFile?: string;
  wranglerConfig?: string;
}

const VALID_COMMANDS = new Set<CommandName>(['preflight', 'emit', 'load', 'reconcile', 'run']);

function nextValue(argv: string[], idx: number, flag: string): string {
  const val = argv[idx + 1];
  if (!val || val.startsWith('--')) throw new Error(`Missing value for ${flag}`);
  return val;
}

export function parseCliArgs(argv: string[]): CliArgs {
  const [rawCmd, ...rest] = argv;
  if (!rawCmd || !VALID_COMMANDS.has(rawCmd as CommandName)) {
    throw new Error(`Usage: cli.ts <preflight|emit|load|reconcile|run> [options]`);
  }
  const parsed: CliArgs = {
    command: rawCmd as CommandName,
    collection: 'writing_questions',
    outDir: './etl-out',
    chunkCap: DEFAULT_CHUNK_CAP_BYTES,
    remote: false,
    dryRun: false,
    bucketSize: BUCKET_SIZE,
  };

  for (let i = 0; i < rest.length; i += 1) {
    const flag = rest[i];
    if (flag === '--input') { parsed.input = nextValue(rest, i, flag); i += 1; }
    else if (flag === '--mongo-uri') { parsed.mongoUri = nextValue(rest, i, flag); i += 1; }
    else if (flag === '--db') { parsed.db = nextValue(rest, i, flag); i += 1; }
    else if (flag === '--collection') { parsed.collection = nextValue(rest, i, flag); i += 1; }
    else if (flag === '--out-dir') { parsed.outDir = nextValue(rest, i, flag); i += 1; }
    else if (flag === '--offload-dir') { parsed.offloadDir = nextValue(rest, i, flag); i += 1; }
    else if (flag === '--chunk-cap') { parsed.chunkCap = Number(nextValue(rest, i, flag)); i += 1; }
    else if (flag === '--database') { parsed.database = nextValue(rest, i, flag); i += 1; }
    else if (flag === '--resume-from') { parsed.resumeFrom = nextValue(rest, i, flag); i += 1; }
    else if (flag === '--seed-iso') { parsed.seedIso = nextValue(rest, i, flag); i += 1; }
    else if (flag === '--bucket-size') { parsed.bucketSize = Number(nextValue(rest, i, flag)); i += 1; }
    else if (flag === '--sqlite-file') { parsed.sqliteFile = nextValue(rest, i, flag); i += 1; }
    else if (flag === '--wrangler-config') { parsed.wranglerConfig = nextValue(rest, i, flag); i += 1; }
    else if (flag === '--remote') { parsed.remote = true; }
    else if (flag === '--local') { parsed.remote = false; }
    else if (flag === '--dry-run') { parsed.dryRun = true; }
    else throw new Error(`Unknown CLI flag: ${flag}`);
  }
  if (!Number.isInteger(parsed.chunkCap) || parsed.chunkCap <= 0) {
    throw new RangeError(`--chunk-cap must be a positive integer, got: ${parsed.chunkCap}`);
  }
  if (!Number.isInteger(parsed.bucketSize) || parsed.bucketSize <= 0) {
    throw new RangeError(`--bucket-size must be a positive integer, got: ${parsed.bucketSize}`);
  }
  return parsed;
}

async function loadDataset(args: CliArgs): Promise<QuestionsEtlDataset> {
  if (args.input && args.mongoUri) {
    throw new Error('Specify either --input or --mongo-uri, not both');
  }
  if (args.input) {
    const docs = await readQuestionsFromFile(args.input);
    return transformQuestionsDataset(docs, { seedIso: args.seedIso });
  }
  if (args.mongoUri) {
    if (!args.db) throw new Error('--db <name> is required when using --mongo-uri');
    const docs = await readQuestionsFromMongo(args.mongoUri, args.db, args.collection);
    return transformQuestionsDataset(docs, { seedIso: args.seedIso });
  }
  throw new Error('Either --input <file> or --mongo-uri <uri> --db <name> is required');
}

async function runReconcile(dataset: QuestionsEtlDataset, args: CliArgs): Promise<void> {
  if (args.sqliteFile) {
    const db = new DatabaseSync(args.sqliteFile, { readOnly: true });
    try {
      const report = await reconcileDataset(dataset, createSqliteReconcileTarget(db), {
        bucketSize: args.bucketSize,
      });
      console.log(JSON.stringify(report, null, 2));
      if (!report.ok) throw new Error(`Reconcile failed with ${report.mismatchCount} mismatch(es)`);
    } finally {
      db.close();
    }
    return;
  }
  if (!args.database) throw new Error('--database <d1-db> (or --sqlite-file <path>) is required');
  const target = createWranglerReconcileTarget(args.database, {
    remote: args.remote,
    wranglerConfig: args.wranglerConfig,
  });
  const report = await reconcileDataset(dataset, target, { bucketSize: args.bucketSize });
  console.log(JSON.stringify(report, null, 2));
  if (!report.ok) throw new Error(`Reconcile failed with ${report.mismatchCount} mismatch(es)`);
}

export async function runCli(argv: string[]): Promise<void> {
  const args = parseCliArgs(argv);
  if (args.command === 'load') {
    if (!args.database) throw new Error('--database <d1-db> is required for load');
    const res = await loadSqlChunksToD1({
      sqlDir: args.outDir,
      database: args.database,
      remote: args.remote,
      resumeFrom: args.resumeFrom,
      dryRun: args.dryRun,
      wranglerConfig: args.wranglerConfig,
    });
    console.log(JSON.stringify(res, null, 2));
    return;
  }

  const dataset = await loadDataset(args);
  const preflight = runPreflightChecks(dataset, { offloadDir: args.offloadDir });

  if (args.command === 'preflight') {
    console.log(JSON.stringify(preflight, null, 2));
    assertPreflightPassed(preflight);
    return;
  }
  assertPreflightPassed(preflight);

  if (args.command === 'emit' || args.command === 'run') {
    const emitted = emitSqlChunks(dataset, args.outDir, { chunkCapBytes: args.chunkCap });
    console.log(JSON.stringify({ preflight, emitted }, null, 2));
  }
  if (args.command === 'run') {
    if (!args.database) throw new Error('--database <d1-db> is required for run');
    const loaded = await loadSqlChunksToD1({
      sqlDir: args.outDir,
      database: args.database,
      remote: args.remote,
      resumeFrom: args.resumeFrom,
      dryRun: args.dryRun,
      wranglerConfig: args.wranglerConfig,
    });
    console.log(JSON.stringify({ loaded }, null, 2));
    if (!args.dryRun) await runReconcile(dataset, args);
    return;
  }
  if (args.command === 'reconcile') {
    await runReconcile(dataset, args);
  }
}

const isEntrypoint =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isEntrypoint) {
  runCli(process.argv.slice(2)).catch((err: unknown) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exitCode = 1;
  });
}
