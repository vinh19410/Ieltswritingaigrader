import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type {
  D1QuestionRawPayloadRow,
  D1QuestionSurfaceRow,
  D1WritingQuestionRow,
  ReconcileBucketMismatch,
} from './types.ts';
import { canonicalizeJsonString } from './utf8-nfc-escape.ts';
import { buildWranglerCommandArgs, resolveWranglerBin } from './wrangler-cli.ts';

export const BUCKET_SIZE = 1000;

export interface ReconcileTarget {
  query<T extends Record<string, unknown>>(sql: string): Promise<T[]>;
}

export type WranglerJsonExecutor = (cmd: string, args: string[]) => Promise<string> | string;

export function createSqliteReconcileTarget(db: DatabaseSync): ReconcileTarget {
  return {
    async query<T extends Record<string, unknown>>(sql: string): Promise<T[]> {
      return db.prepare(sql).all() as unknown as T[];
    },
  };
}

function parseWranglerJsonOutput<T>(stdout: string): Array<{ success?: boolean; results?: T[] }> {
  const trimmed = stdout.trim();
  const lines = trimmed.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    if (lines[i]!.trimStart().startsWith('[')) {
      try {
        const parsed = JSON.parse(lines.slice(i).join('\n')) as unknown;
        if (Array.isArray(parsed)) return parsed as Array<{ success?: boolean; results?: T[] }>;
      } catch {
        // Skip non-JSON lines such as wrangler [WARNING] banners
      }
    }
  }
  throw new Error(`Unexpected wrangler JSON output: ${trimmed.slice(0, 200)}`);
}

export function createWranglerReconcileTarget(
  database: string,
  options?: {
    remote?: boolean;
    wranglerBin?: string;
    wranglerConfig?: string;
    wranglerEnv?: string;
    executor?: WranglerJsonExecutor;
  },
): ReconcileTarget {
  const remote = options?.remote ?? true;
  const bin = resolveWranglerBin(options?.wranglerBin);
  const execFn: WranglerJsonExecutor =
    options?.executor ??
    ((cmd, args) => execFileSync(cmd, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }));

  return {
    async query<T extends Record<string, unknown>>(sql: string): Promise<T[]> {
      const args = buildWranglerCommandArgs(
        database,
        sql,
        remote,
        options?.wranglerConfig,
        options?.wranglerEnv,
      );
      const stdout = (await execFn(bin, args)).trim();
      const parsed = parseWranglerJsonOutput<T>(stdout);
      if (parsed.length === 0 || parsed[0]?.success !== true) {
        throw new Error(`Wrangler D1 query failed: ${stdout.slice(0, 300)}`);
      }
      return parsed[0]?.results ?? [];
    },
  };
}

export interface CanonicalRow {
  id: string;
  canonical: string;
}

const optNull = (v: unknown): string | null => (v === undefined || v === null ? null : String(v));

export function canonicalizeQuestionRow(r: D1WritingQuestionRow): CanonicalRow {
  return {
    id: r.id,
    canonical: JSON.stringify([
      r.id, r.contentHash, r.task, r.type, r.status, r.title, r.promptText,
      r.sourceUrl, r.sourceImageUrl, canonicalizeJsonString(r.tagsJson),
      canonicalizeJsonString(r.visualInventoryJson), canonicalizeJsonString(r.metaJson),
      r.createdAt, r.updatedAt,
    ]),
  };
}

export function canonicalizeQuestionSqlRow(r: Record<string, unknown>): CanonicalRow {
  return canonicalizeQuestionRow({
    id: String(r.id), contentHash: String(r.content_hash),
    task: String(r.task) as D1WritingQuestionRow['task'], type: String(r.type),
    status: String(r.status) as D1WritingQuestionRow['status'], title: String(r.title),
    promptText: String(r.prompt_text), sourceUrl: optNull(r.source_url),
    sourceImageUrl: optNull(r.source_image_url), tagsJson: String(r.tags_json),
    visualInventoryJson: optNull(r.visual_inventory_json), metaJson: optNull(r.meta_json),
    createdAt: String(r.created_at), updatedAt: String(r.updated_at),
  });
}

export function canonicalizeSurfaceRow(r: D1QuestionSurfaceRow): CanonicalRow {
  return {
    id: `${r.questionId}:${r.surfaceType}:${r.version}`,
    canonical: JSON.stringify([
      r.questionId, r.surfaceType, r.version, r.sourceHash, r.generatedAt,
      canonicalizeJsonString(r.payloadJson),
    ]),
  };
}

export function canonicalizeSurfaceSqlRow(r: Record<string, unknown>): CanonicalRow {
  return canonicalizeSurfaceRow({
    questionId: String(r.question_id),
    surfaceType: String(r.surface_type) as D1QuestionSurfaceRow['surfaceType'],
    version: String(r.version), sourceHash: String(r.source_hash),
    generatedAt: String(r.generated_at), payloadJson: String(r.payload_json),
  });
}

export function canonicalizeRawPayloadRow(r: D1QuestionRawPayloadRow): CanonicalRow {
  return {
    id: r.questionId,
    canonical: JSON.stringify([
      r.questionId, canonicalizeJsonString(r.rawPayloadJson), r.rawPayloadR2Key, r.updatedAt,
    ]),
  };
}

export function canonicalizeRawPayloadSqlRow(r: Record<string, unknown>): CanonicalRow {
  return canonicalizeRawPayloadRow({
    questionId: String(r.question_id),
    rawPayloadJson: optNull(r.raw_payload_json),
    rawPayloadR2Key: optNull(r.raw_payload_r2_key),
    updatedAt: String(r.updated_at),
  });
}

function hashBucket(rows: CanonicalRow[]): string {
  const hash = createHash('sha256');
  for (const row of rows) {
    hash.update(row.canonical);
    hash.update('\n');
  }
  return hash.digest('hex');
}

export function compareBuckets(
  table: string,
  expected: CanonicalRow[],
  actual: CanonicalRow[],
  bucketSize: number,
): ReconcileBucketMismatch[] {
  const mismatches: ReconcileBucketMismatch[] = [];
  const totalBuckets = Math.max(
    Math.ceil(expected.length / bucketSize),
    Math.ceil(actual.length / bucketSize),
  );
  for (let b = 0; b < totalBuckets; b += 1) {
    const start = b * bucketSize;
    const expSlice = expected.slice(start, start + bucketSize);
    const actSlice = actual.slice(start, start + bucketSize);
    const expHash = hashBucket(expSlice);
    const actHash = hashBucket(actSlice);
    if (expHash === actHash) continue;

    let firstMismatchId = 'unknown';
    const maxLen = Math.max(expSlice.length, actSlice.length);
    for (let i = 0; i < maxLen; i += 1) {
      const e = expSlice[i];
      const a = actSlice[i];
      if (!e || !a || e.canonical !== a.canonical) {
        firstMismatchId = e?.id ?? a?.id ?? 'unknown';
        break;
      }
    }
    mismatches.push({ table, bucketIndex: b, expectedHash: expHash, actualHash: actHash, firstMismatchId });
  }
  return mismatches;
}
