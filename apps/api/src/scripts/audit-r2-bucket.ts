import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import {
  analyzeR2Bucket,
  DEFAULT_STALE_TMP_HOURS,
  DEFAULT_TOP_N,
  formatAuditReportMarkdown,
  type R2BucketAuditReport,
} from './r2-bucket-audit-analyzer';
import {
  createR2S3Client,
  DEFAULT_R2_BUCKET,
  getBucketLifecycleRules,
  listAllR2Objects,
  listIncompleteMultipartUploads,
  loadMongoReferencedKeys,
  loadReferencedKeysFromFile,
  parseCliFlags,
  resolveR2Config,
  type MinimalR2S3Client,
} from './r2-storage-client';

export interface AuditCliArgs {
  help: boolean;
  bucket?: string;
  prefix?: string;
  topN: number;
  staleTmpHours: number;
  referencedKeysFile?: string;
  checkMongo: boolean;
  jsonOut?: string;
  mdOut?: string;
}

export function parseAuditCliArgs(argv: readonly string[]): AuditCliArgs {
  const { flags } = parseCliFlags(argv);
  const str = (key: string): string | undefined =>
    typeof flags[key] === 'string' && (flags[key] as string).trim() !== ''
      ? (flags[key] as string).trim()
      : undefined;
  const num = (key: string, fallback: number): number => {
    const raw = str(key);
    if (!raw) return fallback;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      throw new Error(`Invalid numeric value for --${key}: ${raw}`);
    }
    return Math.floor(parsed);
  };

  return {
    help: Boolean(flags.help || flags.h),
    bucket: str('bucket'),
    prefix: str('prefix'),
    topN: num('top', DEFAULT_TOP_N),
    staleTmpHours: num('stale-tmp-hours', DEFAULT_STALE_TMP_HOURS),
    referencedKeysFile: str('referenced-keys-file'),
    checkMongo: Boolean(flags['check-mongo']),
    jsonOut: str('json-out'),
    mdOut: str('md-out'),
  };
}

export function printAuditUsage(): void {
  console.log(`Usage: pnpm --filter @writebuddy/api run r2:audit [options]

Read-only audit for Cloudflare R2 bucket storage usage (never mutates R2 or DB).

Options:
  --bucket <name>                R2 bucket name (default: R2_BUCKET_NAME or "${DEFAULT_R2_BUCKET}")
  --prefix <prefix>              Optional key prefix filter
  --top <n>                      Number of largest objects to list (default: ${DEFAULT_TOP_N})
  --stale-tmp-hours <hours>      Age threshold for stale tmp objects (default: ${DEFAULT_STALE_TMP_HOURS})
  --referenced-keys-file <path>  Optional JSON/text/D1-JSON file of active keys/URLs for orphan check
  --check-mongo                  Optional read-only MongoDB writing_questions lookup for orphan check
  --json-out <path>              Write full JSON audit report to file
  --md-out <path>                Write Markdown audit report to file
  --help                         Show this help message

Required env:
  CLOUDFLARE_ACCOUNT_ID (or R2_ACCOUNT_ID), R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY
`);
}

export async function runAuditR2Bucket(
  args: AuditCliArgs,
  deps: {
    client: MinimalR2S3Client;
    bucket: string;
    referencedKeys?: Set<string>;
    referenceSourceLabel?: string;
    now?: Date;
  },
): Promise<{ report: R2BucketAuditReport; markdown: string }> {
  const [objects, multipartUploads, lifecycleRules] = await Promise.all([
    listAllR2Objects(deps.client, deps.bucket, args.prefix),
    listIncompleteMultipartUploads(deps.client, deps.bucket, args.prefix),
    getBucketLifecycleRules(deps.client, deps.bucket),
  ]);

  const report = analyzeR2Bucket({
    bucket: deps.bucket,
    scannedAt: deps.now ?? new Date(),
    objects,
    multipartUploads,
    lifecycleRules,
    referencedKeys: deps.referencedKeys,
    referenceSourceLabel: deps.referenceSourceLabel,
    topN: args.topN,
    staleTmpHours: args.staleTmpHours,
  });

  const markdown = formatAuditReportMarkdown(report);
  return { report, markdown };
}

async function main(): Promise<void> {
  const args = parseAuditCliArgs(process.argv.slice(2));
  if (args.help) {
    printAuditUsage();
    return;
  }

  const config = resolveR2Config(process.env, args.bucket);
  const client = createR2S3Client(config);

  const referencedKeys = new Set<string>();
  const refSources: string[] = [];

  if (args.referencedKeysFile) {
    for (const key of loadReferencedKeysFromFile(args.referencedKeysFile)) referencedKeys.add(key);
    refSources.push(`file:${args.referencedKeysFile}`);
  }
  if (args.checkMongo) {
    for (const key of await loadMongoReferencedKeys(process.env)) referencedKeys.add(key);
    refSources.push('mongodb:writing_questions');
  }

  const { report, markdown } = await runAuditR2Bucket(args, {
    client,
    bucket: config.bucket,
    referencedKeys: refSources.length > 0 ? referencedKeys : undefined,
    referenceSourceLabel: refSources.length > 0 ? refSources.join(' + ') : undefined,
  });

  console.log(markdown);

  if (args.jsonOut) {
    mkdirSync(dirname(args.jsonOut), { recursive: true });
    writeFileSync(args.jsonOut, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    console.error(`\n[r2:audit] Saved JSON report -> ${args.jsonOut}`);
  }
  if (args.mdOut) {
    mkdirSync(dirname(args.mdOut), { recursive: true });
    writeFileSync(args.mdOut, `${markdown}\n`, 'utf8');
    console.error(`[r2:audit] Saved Markdown report -> ${args.mdOut}`);
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error(`[r2:audit] Error: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  });
}
