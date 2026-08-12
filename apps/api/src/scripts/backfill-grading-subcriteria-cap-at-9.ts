import { MongoClient, type Collection, type Db, type Document } from 'mongodb';

// grading_results.subCriteria values follow the IELTS band scale (max 9).
// Historical rows have some values = 10 from the earlier 0-10 prompt/schema;
// this script caps every affected numeric field back to 9. Idempotent — safe to
// re-run: filter matches only docs still containing a value > 9.

const COLLECTION_NAME = 'grading_results';
const MAX_BAND = 9;
const CRITERIA = [
  'taskResponse',
  'coherenceCohesion',
  'lexicalResource',
  'grammaticalRange',
] as const;
type Criterion = (typeof CRITERIA)[number];

const DEFAULT_BATCH_SIZE = 200;

export type GradingResultDocument = {
  _id: unknown;
  essayId?: unknown;
} & Partial<Record<Criterion, { subCriteria?: Record<string, unknown> } | undefined>>;

export type SubCriteriaCapUpdate = {
  _id: unknown;
  essayId: unknown;
  criterion: Criterion;
  key: string;
  oldValue: number;
  newValue: typeof MAX_BAND;
};

export type SkippedNonNumeric = {
  _id: unknown;
  criterion: Criterion;
  key: string;
  rawValue: unknown;
};

export type BackfillPlan = {
  updates: SubCriteriaCapUpdate[];
  scanned: number;
  unchanged: number;
  skippedNonNumeric: SkippedNonNumeric[];
};

export type BackfillRuntimeConfig = {
  uri: string;
  dbName: string;
  apply: boolean;
  batchSize: number;
};

// Pure builder: given raw docs, return updates + diagnostics.
// Numeric > 9 → clamp update. Non-numeric captured for operator review.
export function buildBackfillPlan(
  documents: readonly GradingResultDocument[],
): BackfillPlan {
  const updates: SubCriteriaCapUpdate[] = [];
  const skippedNonNumeric: SkippedNonNumeric[] = [];
  let unchanged = 0;

  for (const doc of documents) {
    let docTouched = false;
    for (const criterion of CRITERIA) {
      const bucket = doc[criterion];
      if (!bucket || typeof bucket !== 'object') continue;
      const subCriteria = bucket.subCriteria;
      if (!subCriteria || typeof subCriteria !== 'object') continue;

      for (const [key, raw] of Object.entries(subCriteria)) {
        if (typeof raw === 'number' && Number.isFinite(raw)) {
          if (raw > MAX_BAND) {
            updates.push({
              _id: doc._id,
              essayId: doc.essayId,
              criterion,
              key,
              oldValue: raw,
              newValue: MAX_BAND,
            });
            docTouched = true;
          }
        } else {
          skippedNonNumeric.push({ _id: doc._id, criterion, key, rawValue: raw });
        }
      }
    }
    if (!docTouched) unchanged++;
  }

  return { updates, scanned: documents.length, unchanged, skippedNonNumeric };
}

export function validateBackfillRuntimeConfig(input: {
  uri: string | undefined;
  dbName: string | undefined;
  apply: boolean;
  confirmDb: string | undefined;
  batchSize: number;
}): BackfillRuntimeConfig {
  if (!input.uri) throw new Error('MONGODB_URI is required');
  if (!input.dbName) throw new Error('MONGODB_DB_NAME is required');
  if (input.apply && input.confirmDb !== input.dbName) {
    throw new Error('Refusing --apply: --confirm-db must exactly match MONGODB_DB_NAME');
  }
  if (input.batchSize <= 0) throw new Error('--batch-size must be positive');
  return {
    uri: input.uri,
    dbName: input.dbName,
    apply: input.apply,
    batchSize: input.batchSize,
  };
}

// Query only docs still holding a value > 9 in any of the four criteria buckets,
// so the scan stays proportional to remaining work (idempotency + re-runnable).
export function buildScanFilter(): Document {
  // $gt against numeric types (int, long, double) surfaces any subCriteria value
  // still > 9. Non-numeric entries fail the comparison silently and are handled
  // by the plan builder's `skippedNonNumeric` diagnostic instead.
  return {
    $expr: {
      $or: CRITERIA.map((c) => ({
        $anyElementTrue: {
          $map: {
            input: { $objectToArray: { $ifNull: [`$${c}.subCriteria`, {}] } },
            as: 'entry',
            in: { $gt: ['$$entry.v', MAX_BAND] },
          },
        },
      })),
    },
  };
}

export async function applyBackfillPlan(
  collection: Collection,
  plan: BackfillPlan,
  batchSize = DEFAULT_BATCH_SIZE,
): Promise<{ matched: number; modified: number }> {
  // Group updates by document _id so each doc mutates in one $set operation.
  const byDoc = new Map<string, SubCriteriaCapUpdate[]>();
  for (const u of plan.updates) {
    const key = String(u._id);
    const arr = byDoc.get(key) ?? [];
    arr.push(u);
    byDoc.set(key, arr);
  }

  let matched = 0;
  let modified = 0;
  const entries = Array.from(byDoc.values());
  for (let offset = 0; offset < entries.length; offset += batchSize) {
    const batch = entries.slice(offset, offset + batchSize);
    const result = await collection.bulkWrite(
      batch.map((docUpdates) => {
        // $min per field: atomic, race-safe, and only writes when the stored
        // value is still > 9. Makes re-runs a true no-op independent of the
        // dry-run snapshot's staleness vs. concurrent writers.
        const minDoc: Record<string, number> = {};
        for (const u of docUpdates) {
          minDoc[`${u.criterion}.subCriteria.${u.key}`] = u.newValue;
        }
        return {
          updateOne: {
            filter: { _id: docUpdates[0]._id as never },
            update: { $min: minDoc },
          },
        };
      }),
      { ordered: false },
    );
    matched += result.matchedCount;
    modified += result.modifiedCount;
  }
  return { matched, modified };
}

function parseArgs(argv: readonly string[]): {
  apply: boolean;
  confirmDb: string | undefined;
  batchSize: number;
  help: boolean;
} {
  const args = argv.slice(2);
  const apply = args.includes('--apply');
  const help = args.includes('--help') || args.includes('-h');
  const confirmIdx = args.indexOf('--confirm-db');
  const confirmDb = confirmIdx >= 0 ? args[confirmIdx + 1] : undefined;
  const batchIdx = args.indexOf('--batch-size');
  const batchSize = batchIdx >= 0 ? Number(args[batchIdx + 1]) : DEFAULT_BATCH_SIZE;
  return { apply, confirmDb, batchSize, help };
}

function printHelp(): void {
  console.log(`Usage: backfill-grading-subcriteria-cap-at-9 [--apply --confirm-db <dbName>] [--batch-size N]

Caps every grading_results.<criterion>.subCriteria.<key> numeric value > 9 down
to 9. Dry-run by default. IMPORTANT: back up the database before running with
--apply per project rules.

Env:
  MONGODB_URI       required
  MONGODB_DB_NAME   required

Examples:
  MONGODB_URI=... MONGODB_DB_NAME=writebuddy_prod \\
    tsx apps/api/src/scripts/backfill-grading-subcriteria-cap-at-9.ts

  MONGODB_URI=... MONGODB_DB_NAME=writebuddy_prod \\
    tsx apps/api/src/scripts/backfill-grading-subcriteria-cap-at-9.ts \\
    --apply --confirm-db=writebuddy_prod
`);
}

function summarizePlan(dbName: string, plan: BackfillPlan, apply: boolean): void {
  console.log(
    JSON.stringify({
      database: dbName,
      collection: COLLECTION_NAME,
      apply,
      scanned: plan.scanned,
      docsToUpdate: new Set(plan.updates.map((u) => String(u._id))).size,
      fieldsToUpdate: plan.updates.length,
      unchanged: plan.unchanged,
      skippedNonNumeric: plan.skippedNonNumeric.length,
      sampleUpdates: plan.updates.slice(0, 5).map((u) => ({
        essayId: String(u.essayId),
        path: `${u.criterion}.subCriteria.${u.key}`,
        old: u.oldValue,
        new: u.newValue,
      })),
      sampleSkipped: plan.skippedNonNumeric.slice(0, 5).map((s) => ({
        _id: String(s._id),
        path: `${s.criterion}.subCriteria.${s.key}`,
        rawType: typeof s.rawValue,
      })),
    }),
  );
}

async function loadCandidateDocuments(db: Db): Promise<GradingResultDocument[]> {
  const projection: Record<string, 1> = { _id: 1, essayId: 1 };
  for (const c of CRITERIA) projection[`${c}.subCriteria`] = 1;
  return (await db
    .collection(COLLECTION_NAME)
    .find(buildScanFilter(), { projection })
    .toArray()) as GradingResultDocument[];
}

async function main(): Promise<void> {
  const parsed = parseArgs(process.argv);
  if (parsed.help) {
    printHelp();
    return;
  }
  const cfg = validateBackfillRuntimeConfig({
    uri: process.env.MONGODB_URI,
    dbName: process.env.MONGODB_DB_NAME,
    apply: parsed.apply,
    confirmDb: parsed.confirmDb,
    batchSize: parsed.batchSize,
  });

  const client = new MongoClient(cfg.uri, { appName: 'writebuddy-subcriteria-cap-backfill' });
  try {
    await client.connect();
    const db = client.db(cfg.dbName);
    const docs = await loadCandidateDocuments(db);
    const plan = buildBackfillPlan(docs);
    summarizePlan(cfg.dbName, plan, cfg.apply);

    if (!cfg.apply) {
      console.log('[dry-run] no writes performed. Re-run with --apply --confirm-db=<db>.');
      return;
    }
    if (plan.updates.length === 0) {
      console.log('[apply] nothing to update.');
      return;
    }

    const collection = db.collection(COLLECTION_NAME);
    const result = await applyBackfillPlan(collection, plan, cfg.batchSize);
    console.log(JSON.stringify({ apply: true, ...result }));

    // Post-check: rerun scan; should be empty.
    const verifyDocs = await loadCandidateDocuments(db);
    const verifyPlan = buildBackfillPlan(verifyDocs);
    if (verifyPlan.updates.length !== 0) {
      throw new Error(
        `Verification failed: ${verifyPlan.updates.length} field(s) still > ${MAX_BAND}`,
      );
    }
    console.log('[verify] no remaining fields > 9.');
  } finally {
    await client.close();
  }
}

if (/backfill-grading-subcriteria-cap-at-9\.(?:ts|js)$/u.test(process.argv[1] ?? '')) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : 'Backfill failed');
    process.exitCode = 1;
  });
}
