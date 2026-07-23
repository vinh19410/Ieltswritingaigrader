import { MongoClient, type Collection, type Db, type Document } from 'mongodb';
import { tryNormalizePhonetic } from '@writebuddy/contracts';

const LEGACY_FIELD = 'ipa';
const COLLECTION_NAME = 'vocabulary_cache';
const DEFAULT_BATCH_SIZE = 100;

export type VocabularyCacheDocument = {
  _id: unknown;
  phonetic?: unknown;
  [key: string]: unknown;
};

export type PlannedVocabularyUpdate = {
  id: unknown;
  normalizedPhonetic: string;
  originalPhonetic: unknown;
  originalLegacy: unknown;
  hasPhonetic: boolean;
  hasLegacy: boolean;
  source: 'phonetic' | 'legacy';
  conflict: boolean;
};

export type VocabularyMigrationPlan = {
  updates: PlannedVocabularyUpdate[];
  conflicts: unknown[];
  invalid: unknown[];
  unchanged: number;
};

export type VocabularyMigrationRuntimeConfig = {
  uri: string;
  dbName: string;
};

export function validateVocabularyMigrationRuntimeConfig(input: {
  uri: string | undefined;
  dbName: string | undefined;
  apply: boolean;
  confirmDb: string | undefined;
}): VocabularyMigrationRuntimeConfig {
  if (!input.uri) throw new Error('MONGODB_URI is required');
  if (!input.dbName) throw new Error('MONGODB_DB_NAME is required');
  if (input.apply && input.confirmDb !== input.dbName) {
    throw new Error('Refusing --apply: --confirm-db must exactly match MONGODB_DB_NAME');
  }

  return { uri: input.uri, dbName: input.dbName };
}

export function isVocabularyCacheMigrationComplete(plan: VocabularyMigrationPlan): boolean {
  return plan.updates.length === 0 && plan.conflicts.length === 0 && plan.invalid.length === 0;
}

export function planVocabularyCacheMigration(
  documents: readonly VocabularyCacheDocument[],
): VocabularyMigrationPlan {
  const updates: PlannedVocabularyUpdate[] = [];
  const conflicts: unknown[] = [];
  const invalid: unknown[] = [];
  let unchanged = 0;

  for (const document of documents) {
    const hasPhonetic = Object.prototype.hasOwnProperty.call(document, 'phonetic');
    const hasLegacy = Object.prototype.hasOwnProperty.call(document, LEGACY_FIELD);
    const canonicalPhonetic = tryNormalizePhonetic(document.phonetic);
    const legacyPhonetic = tryNormalizePhonetic(document[LEGACY_FIELD]);

    if (!canonicalPhonetic && !legacyPhonetic) {
      invalid.push(document._id);
      continue;
    }

    const conflict = Boolean(canonicalPhonetic && legacyPhonetic && canonicalPhonetic !== legacyPhonetic);
    if (conflict) conflicts.push(document._id);

    const normalizedPhonetic = canonicalPhonetic ?? legacyPhonetic!;
    const source = canonicalPhonetic ? 'phonetic' : 'legacy';
    const needsUpdate = document.phonetic !== normalizedPhonetic || hasLegacy;

    if (!needsUpdate) {
      unchanged++;
      continue;
    }

    updates.push({
      id: document._id,
      normalizedPhonetic,
      originalPhonetic: document.phonetic,
      originalLegacy: document[LEGACY_FIELD],
      hasPhonetic,
      hasLegacy,
      source,
      conflict,
    });
  }

  return { updates, conflicts, invalid, unchanged };
}

export function buildVocabularyCasFilter(update: PlannedVocabularyUpdate): Document {
  const clauses: Document[] = [{ _id: update.id }];
  clauses.push(buildExpectedFieldClause('phonetic', update.hasPhonetic, update.originalPhonetic));
  clauses.push(buildExpectedFieldClause(LEGACY_FIELD, update.hasLegacy, update.originalLegacy));
  return { $and: clauses };
}

function buildExpectedFieldClause(field: string, exists: boolean, value: unknown): Document {
  if (!exists) return { [field]: { $exists: false } };
  return { $and: [{ [field]: { $exists: true } }, { [field]: { $eq: value } }] };
}

export async function applyVocabularyCacheMigration(
  collection: Collection,
  plan: VocabularyMigrationPlan,
  batchSize = DEFAULT_BATCH_SIZE,
): Promise<{ matched: number; modified: number }> {
  let matched = 0;
  let modified = 0;

  for (let offset = 0; offset < plan.updates.length; offset += batchSize) {
    const batch = plan.updates.slice(offset, offset + batchSize);
    const result = await collection.bulkWrite(
      batch.map((update) => ({
        updateOne: {
          filter: buildVocabularyCasFilter(update),
          update: {
            $set: { phonetic: update.normalizedPhonetic },
            $unset: { [LEGACY_FIELD]: '' },
          },
        },
      })),
      { ordered: true },
    );

    matched += result.matchedCount;
    modified += result.modifiedCount;
    if (result.matchedCount !== batch.length) {
      throw new Error(`Migration CAS conflict: expected ${batch.length}, matched ${result.matchedCount}`);
    }
  }

  return { matched, modified };
}

async function main(): Promise<void> {
  const args = new Set(process.argv.slice(2));
  if (args.has('--help')) {
    console.log('Usage: migrate-vocabulary-cache-phonetic.js [--dry-run] [--apply --confirm-db <name>]');
    return;
  }

  const apply = args.has('--apply');
  const confirmDbIndex = process.argv.indexOf('--confirm-db');
  const confirmDb = confirmDbIndex >= 0 ? process.argv[confirmDbIndex + 1] : undefined;
  const { uri, dbName } = validateVocabularyMigrationRuntimeConfig({
    uri: process.env.MONGODB_URI,
    dbName: process.env.MONGODB_DB_NAME,
    apply,
    confirmDb,
  });

  const client = new MongoClient(uri, { appName: 'writebuddy-vocabulary-phonetic-migration' });
  try {
    await client.connect();
    const db = client.db(dbName);
    const collection = db.collection(COLLECTION_NAME);
    const documents = await collection
      .find({}, { projection: { _id: 1, phonetic: 1, [LEGACY_FIELD]: 1 } })
      .toArray() as VocabularyCacheDocument[];
    const plan = planVocabularyCacheMigration(documents);

    console.log(JSON.stringify({
      database: dbName,
      collection: COLLECTION_NAME,
      apply,
      total: documents.length,
      updates: plan.updates.length,
      unchanged: plan.unchanged,
      conflicts: plan.conflicts.length,
      conflictIds: plan.conflicts.slice(0, 20).map(formatIdentifier),
      invalid: plan.invalid.length,
      invalidIds: plan.invalid.slice(0, 20).map(formatIdentifier),
    }));

    if (plan.invalid.length > 0) {
      throw new Error(`Migration preflight failed: ${plan.invalid.length} invalid documents`);
    }
    if (!apply || plan.updates.length === 0) return;

    const result = await applyVocabularyCacheMigration(collection, plan);
    const verificationDocuments = await collection
      .find({}, { projection: { _id: 1, phonetic: 1, [LEGACY_FIELD]: 1 } })
      .toArray() as VocabularyCacheDocument[];
    const verificationPlan = planVocabularyCacheMigration(verificationDocuments);
    if (!isVocabularyCacheMigrationComplete(verificationPlan)) {
      throw new Error(
        `Migration verification failed: updates=${verificationPlan.updates.length}, `
        + `conflicts=${verificationPlan.conflicts.length}, invalid=${verificationPlan.invalid.length}`,
      );
    }
    console.log(JSON.stringify({ ...result, remainingLegacy: 0 }));
  } finally {
    await client.close();
  }
}

function formatIdentifier(value: unknown): string {
  return String(value);
}

if (/migrate-vocabulary-cache-phonetic\.(?:ts|js)$/u.test(process.argv[1] ?? '')) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : 'Migration failed');
    process.exitCode = 1;
  });
}
