import { MongoClient, type Db } from 'mongodb';

export const usageText = `Usage: MONGODB_URI=... [MONGODB_DB_NAME=ielts_writing_ai_grader] tsx scripts/telemetry/report-wait-baseline.ts

Prints a 7-day markdown baseline of grading/rewrite latency + completion tokens
from ai_usage_logs, and leave-rate from telemetry_wait_events (kind != tab-hidden).`;

const USAGE_TYPES = ['grading', 'grading_rewrite'] as const;
const WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

export type UsageRow = {
  type: string;
  count: number;
  latencyP50: number | null;
  latencyP90: number | null;
  completionP50: number | null;
  completionP90: number | null;
};

export type LeaveStats = {
  total: number;
  leave: number;
  tabHidden: number;
  leaveRate: number | null;
};

export function loadMongoConfig(env: NodeJS.ProcessEnv): { uri: string; dbName: string } | { error: string } {
  const uri = env.MONGODB_URI;
  if (!uri) return { error: usageText };
  return { uri, dbName: env.MONGODB_DB_NAME ?? 'ielts_writing_ai_grader' };
}

export function percentile(sorted: number[], p: number): number | null {
  if (sorted.length === 0) return null;
  const index = (sorted.length - 1) * p;
  const low = Math.floor(index);
  const high = Math.ceil(index);
  if (low === high) return sorted[low] ?? null;
  const lowValue = sorted[low];
  const highValue = sorted[high];
  if (lowValue === undefined || highValue === undefined) return null;
  return lowValue + (highValue - lowValue) * (index - low);
}

export function leaveStats(kinds: string[]): LeaveStats {
  const total = kinds.length;
  const tabHidden = kinds.filter((kind) => kind === 'tab-hidden').length;
  const leave = total - tabHidden;
  return {
    total,
    leave,
    tabHidden,
    leaveRate: total === 0 ? null : leave / total,
  };
}

function formatNumber(value: number | null, digits = 1): string {
  if (value === null || Number.isNaN(value)) return 'n/a';
  return value.toFixed(digits);
}

export function formatReport(rows: UsageRow[], wait: LeaveStats): string {
  const usageLines = [
    '| type | count | p50 latencyMs | p90 latencyMs | p50 completionTokens | p90 completionTokens |',
    '| --- | ---: | ---: | ---: | ---: | ---: |',
    ...rows.map((row) =>
      `| ${row.type} | ${row.count} | ${formatNumber(row.latencyP50, 0)} | ${formatNumber(row.latencyP90, 0)} | ${formatNumber(row.completionP50, 0)} | ${formatNumber(row.completionP90, 0)} |`,
    ),
  ];
  const waitLines = [
    '| wait events | leave (kind!=tab-hidden) | tab-hidden | leave-rate |',
    '| ---: | ---: | ---: | ---: |',
    `| ${wait.total} | ${wait.leave} | ${wait.tabHidden} | ${wait.leaveRate === null ? 'n/a' : `${(wait.leaveRate * 100).toFixed(1)}%`} |`,
  ];
  return [
    '# Wait baseline (last 7 days)',
    '',
    '## ai_usage_logs',
    ...usageLines,
    '',
    '## telemetry_wait_events',
    ...waitLines,
    '',
  ].join('\n');
}

async function collectUsage(db: Db, since: Date): Promise<UsageRow[]> {
  const rows: UsageRow[] = [];
  for (const type of USAGE_TYPES) {
    const docs = await db.collection('ai_usage_logs').find(
      { type, createdAt: { $gte: since } },
      { projection: { latencyMs: 1, completionTokens: 1 } },
    ).toArray();
    const latencies = docs
      .map((doc) => doc.latencyMs)
      .filter((value): value is number => typeof value === 'number')
      .sort((a, b) => a - b);
    const completions = docs
      .map((doc) => doc.completionTokens)
      .filter((value): value is number => typeof value === 'number')
      .sort((a, b) => a - b);
    rows.push({
      type,
      count: docs.length,
      latencyP50: percentile(latencies, 0.5),
      latencyP90: percentile(latencies, 0.9),
      completionP50: percentile(completions, 0.5),
      completionP90: percentile(completions, 0.9),
    });
  }
  return rows;
}

async function collectLeaveStats(db: Db, since: Date): Promise<LeaveStats> {
  const docs = await db.collection('telemetry_wait_events').find(
    { createdAt: { $gte: since } },
    { projection: { kind: 1 } },
  ).toArray();
  return leaveStats(docs.map((doc) => String(doc.kind ?? '')));
}

export async function main(env = process.env, now = Date.now()): Promise<number> {
  const config = loadMongoConfig(env);
  if ('error' in config) {
    console.error(config.error);
    return 2;
  }

  const client = new MongoClient(config.uri);
  await client.connect();
  try {
    const db = client.db(config.dbName);
    const since = new Date(now - WINDOW_MS);
    const [rows, wait] = await Promise.all([
      collectUsage(db, since),
      collectLeaveStats(db, since),
    ]);
    console.log(formatReport(rows, wait));
    return 0;
  } finally {
    await client.close();
  }
}

if (require.main === module) {
  main().then((code) => process.exit(code)).catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
