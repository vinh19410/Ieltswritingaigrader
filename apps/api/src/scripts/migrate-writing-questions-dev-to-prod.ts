import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { MongoClient, type Document } from 'mongodb'
import { ensureWritingQuestionIndexes } from '../writing-question-importer/ensure-writing-question-indexes'
import type { WritingQuestionDocument } from '../writing-question-importer/build-writing-question-document'

/**
 * One-shot migration script: sync the `writing_questions` catalog from a DEV
 * MongoDB cluster to a PROD cluster by `contentHash` upsert.
 *
 * Why a dedicated script (not `mongorestore --drop`): essays, comments, and AI
 * caches reference prod `_id`s; replacing the collection would break that
 * history. We mirror the importer's upsert contract (`writing-question-repository.ts`):
 *   - match by `contentHash`
 *   - `$set` a whitelist of content fields from dev
 *   - `$setOnInsert` status/createdAt/contentHash only (status always `draft`)
 *   - never `$set` status/_id/createdAt/sampleEssay/writingGuide/cache fields
 *   - omit every undefined optional `$set` key so the driver does not serialize
 *     BSON null and wipe prod optional fields
 *
 * Safety gates (script-enforced; exit non-zero on violation):
 *   - dual URI env (`DEV_MONGODB_URI`, `PROD_MONGODB_URI`); never `MONGODB_URI`
 *   - dev/prod hostnames must differ
 *   - dry-run is default; writes only with `--apply`
 *   - `--apply` requires all of: `CONFIRM_PROD_SYNC=YES`, exact `--confirm-prod-host`
 *     (full hostname, not substring; blocklisted weak tokens rejected; not equal
 *     to dev host), `--backup-dir` containing a non-empty writing_questions dump
 *   - re-plan + pre-apply snapshot before write; abort on drift vs snapshot
 *   - mandatory sourceUrl overlap report (hash-drift signal)
 *
 * Ops-enforced (human, phase-03/04): backup outside repo, GO/NO-GO thresholds,
 * admin/crawl freeze, ban `publish-draft-questions.ts`, lossy-rollback warning.
 */

const COLLECTION_NAME = 'writing_questions'
const DEFAULT_DB_NAME = 'ielts_writing_ai_grader'
const BULK_BATCH_SIZE = 500

/** Weak confirm tokens that must never satisfy `--confirm-prod-host`. */
const HOST_BLOCKLIST = new Set([
  'mongodb.net',
  'localhost',
  '127.0.0.1',
  'cluster0',
])

/** Minimum entropy for a confirm-prod-host value. */
const MIN_HOST_LENGTH = 12

/** Whitelisted `$set` content fields copied from dev on match and insert. */
const CONTENT_FIELD_WHITELIST = [
  'task',
  'type',
  'title',
  'prompt',
  'imageUrl',
  'sourceImageUrl',
  'sourceUrl',
  'sourceName',
  'tags',
  'difficulty',
  'sampleAnswer',
  'rawPayload',
] as const

/**
 * Fields that must NEVER be copied from dev. Asserted in unit tests so a future
 * whitelist edit cannot silently start overwriting prod lifecycle/cache state.
 */
const DENYLIST_FIELDS = [
  'status',
  '_id',
  'createdAt',
  'sampleEssay',
  'sampleEssayFrameworks',
  'writingGuide',
] as const

export interface DevWritingQuestionDoc extends Document {
  _id: unknown
  contentHash?: string
  task?: string
  type?: string
  title?: string
  prompt?: string
  imageUrl?: string
  sourceImageUrl?: string
  sourceUrl?: string
  sourceName?: string
  tags?: unknown[]
  difficulty?: string
  sampleAnswer?: string
  rawPayload?: unknown
  // Prod-only lifecycle/cache fields may also be present on dev docs in tests;
  // they are never copied (denylist). Typed as optional unknowns on purpose.
  status?: unknown
  createdAt?: unknown
  sampleEssay?: unknown
  sampleEssayFrameworks?: unknown
  writingGuide?: unknown
}

export interface ProdWritingQuestionDoc extends Document {
  _id: unknown
  contentHash?: string
  status?: string
  createdAt?: Date
  sampleEssay?: unknown
  sampleEssayFrameworks?: unknown
  writingGuide?: unknown
  imageUrl?: string
  sourceUrl?: string
  title?: string
}

export interface SyncPlanInsert {
  kind: 'insert'
  doc: DevWritingQuestionDoc
  contentHash: string
}

export interface SyncPlanUpdate {
  kind: 'update'
  doc: DevWritingQuestionDoc
  contentHash: string
  prod: ProdWritingQuestionDoc
}

export interface SyncPlan {
  inserts: SyncPlanInsert[]
  updates: SyncPlanUpdate[]
  invalid: DevWritingQuestionDoc[]
  prodOnly: string[]
}

export interface RuntimeConfig {
  apply: boolean
  devUri: string
  prodUri: string
  devHost: string
  prodHost: string
  dbName: string
  confirmProdHost: string
  backupDir?: string
  sample?: number
  planSnapshotPath?: string
  acceptPlanDrift: boolean
}

export interface SourceUrlOverlapReport {
  overlapCount: number
  overlapUrls: string[]
}

/**
 * Parse the hostname out of a MongoDB URI for redacted display and exact-match
 * confirmation. Returns the full host including any Atlas subdomain.
 */
export function parseMongoHost(uri: string): string {
  // mongodb+srv://user:pass@host/db?opts  →  host
  const match = /@([^/?]+)/u.exec(uri)
  if (!match || !match[1]) {
    throw new Error('Could not parse host from MongoDB URI')
  }
  return match[1]
}

/** Redact credentials from a URI for safe stdout display. */
function redactUri(uri: string): string {
  return uri.replace(/\/\/[^@]+@/u, '//***:***@')
}

/**
 * Validate runtime config + all apply-time safety gates. Throws on any
 * violation; never returns a partial apply config.
 */
export function validateRuntimeConfig(input: {
  devUri: string | undefined
  prodUri: string | undefined
  dbName: string | undefined
  apply: boolean
  confirmProdHost: string | undefined
  confirmEnv: string | undefined
  backupDir: string | undefined
  sample?: number
  planSnapshotPath?: string
  acceptPlanDrift?: boolean
}): RuntimeConfig {
  if (!input.devUri) {
    throw new Error('DEV_MONGODB_URI is required (dual-URI migration; never MONGODB_URI)')
  }
  if (!input.prodUri) {
    throw new Error('PROD_MONGODB_URI is required (dual-URI migration; never MONGODB_URI)')
  }

  const dbName = input.dbName || DEFAULT_DB_NAME
  const devHost = parseMongoHost(input.devUri)
  const prodHost = parseMongoHost(input.prodUri)

  if (devHost === prodHost) {
    throw new Error(
      `Refusing migration: DEV and PROD hosts must differ (both resolved to ${redactHost(devHost)})`,
    )
  }

  if (input.apply) {
    if (input.confirmEnv !== 'YES') {
      throw new Error(
        'Refusing --apply: set CONFIRM_PROD_SYNC=YES (exact) in the environment',
      )
    }
    if (!input.confirmProdHost) {
      throw new Error('Refusing --apply: --confirm-prod-host <full-prod-hostname> is required')
    }
    assertConfirmHost(input.confirmProdHost, devHost)
    if (!input.backupDir) {
      throw new Error('Refusing --apply: --backup-dir <path> is required (must contain prod dump)')
    }
  }

  return {
    apply: input.apply,
    devUri: input.devUri,
    prodUri: input.prodUri,
    devHost,
    prodHost,
    dbName,
    confirmProdHost: input.confirmProdHost ?? '',
    backupDir: input.backupDir,
    sample: input.sample,
    planSnapshotPath: input.planSnapshotPath,
    acceptPlanDrift: input.acceptPlanDrift ?? false,
  }
}

/** Enforce the exact-match + blocklist + not-equal-to-dev rule on the confirm host. */
function assertConfirmHost(confirmProdHost: string, devHost: string): void {
  if (confirmProdHost.length < MIN_HOST_LENGTH) {
    throw new Error(
      `Refusing --apply: --confirm-prod-host too short (min ${MIN_HOST_LENGTH} chars; got "${redactHost(confirmProdHost)}")`,
    )
  }
  if (HOST_BLOCKLIST.has(confirmProdHost)) {
    throw new Error(
      `Refusing --apply: --confirm-prod-host "${redactHost(confirmProdHost)}" is blocklisted (too generic)`,
    )
  }
  if (confirmProdHost === devHost) {
    throw new Error(
      'Refusing --apply: --confirm-prod-host must exactly match PROD host and must differ from DEV host',
    )
  }
  // Reject confirm token that is a suffix of (or equal to) dev host, which would
  // let an operator confirm the wrong cluster via a shared Atlas subdomain tail.
  if (devHost.endsWith(confirmProdHost) || confirmProdHost.endsWith(devHost)) {
    throw new Error(
      'Refusing --apply: --confirm-prod-host must not be a suffix-match of the DEV host',
    )
  }
  // Exact match against the parsed PROD host is enforced in main() where the
  // parsed prod host is available. Here we only reject obviously wrong tokens.
}

/** Redact any embedded credentials from a host/uri string for safe logging. */
function redactHost(host: string): string {
  return host.replace(/\/\/[^@]+@/u, '//***@')
}

/**
 * Verify the backup directory exists and contains a non-empty
 * `writing_questions` dump artifact (bson or dump tree). Called only on apply.
 */
export function assertBackupDir(dirPath: string): void {
  if (!existsSync(dirPath)) {
    throw new Error(`--backup-dir not found: ${dirPath} (create a prod dump before apply)`)
  }
  const stat = statSync(dirPath)
  if (!stat.isDirectory()) {
    throw new Error(`--backup-dir is not a directory: ${dirPath}`)
  }
  // Accept either a flat collection .bson file or a mongodump tree containing
  // writing_questions.bson somewhere underneath (one level).
  const entries = readdirSync(dirPath)
  const hasBson = entries.some((name) => /\.bson$/iu.test(name))
  if (hasBson) {
    // Confirm at least one bson is non-empty.
    const bsonFile = entries.find((name) => /\.bson$/iu.test(name))
    const bsonStat = statSync(`${dirPath}/${bsonFile}`)
    if (bsonStat.size <= 0) {
      throw new Error(`--backup-dir writing_questions.bson is empty: ${dirPath}/${bsonFile}`)
    }
    return
  }
  // Dump tree: look for <db>/writing_questions.bson
  for (const sub of entries) {
    const subPath = `${dirPath}/${sub}`
    if (!statSync(subPath).isDirectory()) continue
    const subEntries = readdirSync(subPath)
    const wq = subEntries.find((name) => /^writing_questions\.bson$/iu.test(name))
    if (wq) {
      const wqStat = statSync(`${subPath}/${wq}`)
      if (wqStat.size > 0) return
    }
  }
  throw new Error(
    `--backup-dir must contain a non-empty writing_questions.bson (flat or dump tree): ${dirPath}`,
  )
}

/** Shape of the drift-check snapshot file written by a prior dry-run. */
export interface PlanSnapshot {
  inserts: number
  updates: number
  prodOnly: number
  invalid: number
  /** Epoch ms of the snapshot; used for operator display only. */
  capturedAt?: number
}

/**
 * Compare a freshly built plan against an optional prior snapshot. When a
 * snapshot is supplied and `--accept-plan-drift` is NOT set, any count delta
 * aborts the apply (TOCTOU guard between dry-run sign-off and write).
 */
export function assertPlanMatchesSnapshot(
  plan: SyncPlan,
  snapshot: PlanSnapshot | undefined,
  acceptPlanDrift: boolean,
): void {
  if (!snapshot) return
  const deltas = {
    inserts: plan.inserts.length - snapshot.inserts,
    updates: plan.updates.length - snapshot.updates,
    prodOnly: plan.prodOnly.length - snapshot.prodOnly,
    invalid: plan.invalid.length - snapshot.invalid,
  }
  const drifted = Object.values(deltas).some((d) => d !== 0)
  if (!drifted) return
  if (!acceptPlanDrift) {
    throw new Error(
      `Refusing --apply: plan drifted from snapshot (${JSON.stringify(deltas)}). ` +
        'Re-run dry-run, or pass --accept-plan-drift with documented operator rationale.',
    )
  }
  console.log(`WARN: accepting plan drift ${JSON.stringify(deltas)} (--accept-plan-drift set)`)
}

/** Read a JSON snapshot file from a prior dry-run. Throws on parse errors. */
export function readPlanSnapshot(path: string): PlanSnapshot {
  const raw = readFileSync(path, 'utf8')
  const parsed = JSON.parse(raw) as Partial<PlanSnapshot>
  if (
    typeof parsed.inserts !== 'number' ||
    typeof parsed.updates !== 'number' ||
    typeof parsed.prodOnly !== 'number' ||
    typeof parsed.invalid !== 'number'
  ) {
    throw new Error(
      `Invalid plan snapshot at ${path}: missing required count fields (inserts/updates/prodOnly/invalid)`,
    )
  }
  return {
    inserts: parsed.inserts,
    updates: parsed.updates,
    prodOnly: parsed.prodOnly,
    invalid: parsed.invalid,
    capturedAt: parsed.capturedAt,
  }
}

/** Write a snapshot file for a later apply drift check. */
export function buildPlanSnapshot(plan: SyncPlan): PlanSnapshot {
  return {
    inserts: plan.inserts.length,
    updates: plan.updates.length,
    prodOnly: plan.prodOnly.length,
    invalid: plan.invalid.length,
    capturedAt: Date.now(),
  }
}

/**
 * Build the sync plan from dev docs and a prod-hash index. Pure function — no
 * DB access — so it is unit-testable without a live Mongo.
 */
export function buildSyncPlan(
  devDocs: readonly DevWritingQuestionDoc[],
  prodByHash: Map<string, ProdWritingQuestionDoc>,
): SyncPlan {
  const inserts: SyncPlanInsert[] = []
  const updates: SyncPlanUpdate[] = []
  const invalid: DevWritingQuestionDoc[] = []

  for (const doc of devDocs) {
    const hash = typeof doc.contentHash === 'string' ? doc.contentHash.trim() : ''
    if (!hash) {
      invalid.push(doc)
      continue
    }
    const existing = prodByHash.get(hash)
    if (existing) {
      updates.push({ kind: 'update', doc, contentHash: hash, prod: existing })
    } else {
      inserts.push({ kind: 'insert', doc, contentHash: hash })
    }
  }

  const devHashes = new Set(devDocs.map((d) => d.contentHash).filter(Boolean) as string[])
  const prodOnly: string[] = []
  for (const hash of prodByHash.keys()) {
    if (!devHashes.has(hash)) prodOnly.push(hash)
  }

  return { inserts, updates, invalid, prodOnly }
}

/**
 * Translate the sync plan into `bulkWrite` updateOne ops. Every undefined OR
 * null optional `$set` key is omitted so the Mongo driver cannot serialize
 * BSON null and wipe prod optional fields (legacy dev docs may carry null for
 * optional fields from older imports). Denylist fields are never emitted.
 *
 * `importedAt` is set on insert only (matching the shared
 * `WritingQuestionDocument` schema) and never overwritten on update, so prod
 * audit timestamps survive content sync.
 */
export function toBulkOps(
  plan: SyncPlan,
  now: Date,
): Array<{
  updateOne: {
    filter: Document
    update: { $set: Record<string, unknown>; $setOnInsert: Record<string, unknown> }
    upsert: true
  }
}> {
  const all = [...plan.inserts, ...plan.updates]
  return all.map(({ doc, contentHash }) => {
    const setFields: Record<string, unknown> = { updatedAt: now }

    for (const field of CONTENT_FIELD_WHITELIST) {
      const value = doc[field] as unknown
      // Omit undefined AND null for optional whitelist keys so the driver
      // never serializes BSON null over a populated prod optional field.
      // Empty array tags:[] and empty string "" are real values and kept.
      if (value == null) continue
      setFields[field] = value
    }

    return {
      updateOne: {
        filter: { contentHash },
        update: {
          $set: setFields,
          $setOnInsert: {
            contentHash,
            createdAt: now,
            importedAt: now,
            status: 'draft',
          },
        },
        upsert: true,
      },
    }
  })
}

/**
 * Hash-drift signal: would-insert dev docs whose `sourceUrl` is already
 * present on a prod `published` doc. High overlap suggests admin-edited prod
 * hashes drifted from the crawler hash, so the migration would re-insert
 * near-duplicates instead of updating.
 */
export function buildSourceUrlOverlapReport(
  inserts: readonly { doc: DevWritingQuestionDoc }[],
  prodDocs: readonly ProdWritingQuestionDoc[],
): SourceUrlOverlapReport {
  const insertUrls = new Set(
    inserts
      .map((i) => i.doc.sourceUrl)
      .filter((u): u is string => typeof u === 'string' && u.trim().length > 0),
  )
  const publishedProdUrls = new Set(
    prodDocs
      .filter((d) => d.status === 'published')
      .map((d) => d.sourceUrl)
      .filter((u): u is string => typeof u === 'string' && u.trim().length > 0),
  )

  const overlapUrls = [...insertUrls].filter((u) => publishedProdUrls.has(u)).sort()
  return { overlapCount: overlapUrls.length, overlapUrls }
}

interface ParsedArgs {
  apply: boolean
  confirmProdHost?: string
  backupDir?: string
  sample?: number
  planSnapshotPath?: string
  acceptPlanDrift: boolean
  help: boolean
}

function parseArgs(argv: string[]): ParsedArgs {
  const flags = new Set(argv)
  const help = flags.has('--help')
  const apply = flags.has('--apply')
  const acceptPlanDrift = flags.has('--accept-plan-drift')

  const valueOf = (name: string): string | undefined => {
    const idx = argv.indexOf(name)
    return idx >= 0 ? argv[idx + 1] : undefined
  }
  const confirmProdHost = valueOf('--confirm-prod-host')
  const backupDir = valueOf('--backup-dir')
  const planSnapshotPath = valueOf('--plan-snapshot')
  const sampleRaw = valueOf('--sample')
  const sample = sampleRaw ? Number(sampleRaw) : undefined

  return { apply, confirmProdHost, backupDir, sample, planSnapshotPath, acceptPlanDrift, help }
}

function printHelp(): void {
  console.log(`Usage: migrate-writing-questions-dev-to-prod [flags]

One-shot DEV → PROD sync of the writing_questions catalog by contentHash upsert.

Flags:
  --apply                       Write to PROD (default: dry-run, zero writes).
  --confirm-prod-host <host>    EXACT full prod hostname (required on --apply).
  --backup-dir <path>           Dir with a non-empty writing_questions.bson (required on --apply).
  --plan-snapshot <file>        Re-use a prior dry-run snapshot for drift check.
  --accept-plan-drift           Do not abort when re-plan counts differ from snapshot.
  --sample <n>                  Print N sample update diffs in the report.
  --help                        Show this help.

Env:
  DEV_MONGODB_URI               Read end (dev cluster).
  PROD_MONGODB_URI              Write end (prod cluster).
  MONGODB_DB_NAME               Default: ${DEFAULT_DB_NAME}.
  CONFIRM_PROD_SYNC             Must equal "YES" on --apply.

Forbidden:
  - MONGODB_URI as a fallback for either end.
  - publish-draft-questions.ts (bulk publish-all) before/after this migration.
  - mongorestore --drop whole collection as the primary path.
`)
}

function redactHostForLog(host: string): string {
  return redactHost(host)
}

async function loadDevDocs(
  db: import('mongodb').Db,
): Promise<DevWritingQuestionDoc[]> {
  return db
    .collection<DevWritingQuestionDoc>(COLLECTION_NAME)
    .find({}, { projection: { _id: 1, contentHash: 1, ...projectWhitelist() } })
    .toArray()
}

function projectWhitelist(): Record<string, 0 | 1> {
  const proj: Record<string, 0 | 1> = {}
  for (const f of CONTENT_FIELD_WHITELIST) proj[f] = 1
  return proj
}

async function loadProdDocs(
  db: import('mongodb').Db,
): Promise<ProdWritingQuestionDoc[]> {
  return db
    .collection<ProdWritingQuestionDoc>(COLLECTION_NAME)
    .find(
      {},
      {
        projection: {
          _id: 1,
          contentHash: 1,
          status: 1,
          createdAt: 1,
          imageUrl: 1,
          sourceUrl: 1,
          title: 1,
          sampleEssay: 1,
          sampleEssayFrameworks: 1,
          writingGuide: 1,
        },
      },
    )
    .toArray()
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2))
  if (args.help) {
    printHelp()
    return
  }

  const config = validateRuntimeConfig({
    devUri: process.env.DEV_MONGODB_URI,
    prodUri: process.env.PROD_MONGODB_URI,
    dbName: process.env.MONGODB_DB_NAME,
    apply: args.apply,
    confirmProdHost: args.confirmProdHost,
    confirmEnv: process.env.CONFIRM_PROD_SYNC,
    backupDir: args.backupDir,
    sample: args.sample,
    planSnapshotPath: args.planSnapshotPath,
    acceptPlanDrift: args.acceptPlanDrift,
  })

  if (config.apply) {
    // Final exact-match gate: parsed prod host must equal the confirmed token.
    if (config.confirmProdHost !== config.prodHost) {
      throw new Error(
        `Refusing --apply: --confirm-prod-host must exactly match PROD host\n` +
          `  confirmed: ${redactHostForLog(config.confirmProdHost)}\n` +
          `  resolved:  ${redactHostForLog(config.prodHost)}`,
      )
    }
    if (config.backupDir) assertBackupDir(config.backupDir)
  }

  console.log(`READ_HOST (dev) = ${redactHostForLog(config.devHost)}`)
  console.log(`WRITE_HOST (prod) = ${redactHostForLog(config.prodHost)}`)
  console.log(`mode = ${config.apply ? 'APPLY (writes)' : 'DRY-RUN (zero writes)'}`)

  const devClient = new MongoClient(config.devUri, {
    appName: 'writebuddy-migrate-writing-questions-dev-read',
  })
  const prodClient = new MongoClient(config.prodUri, {
    appName: 'writebuddy-migrate-writing-questions-prod',
  })

  try {
    await devClient.connect()
    await prodClient.connect()
    const devDb = devClient.db(config.dbName)
    const prodDb = prodClient.db(config.dbName)

    if (config.apply) {
      // Ensure unique contentHash index exists on prod before any write.
      await ensureWritingQuestionIndexes(
        prodDb.collection<WritingQuestionDocument>(COLLECTION_NAME),
      )
    }

    const [devDocs, prodDocs] = await Promise.all([
      loadDevDocs(devDb),
      loadProdDocs(prodDb),
    ])

    const prodByHash = new Map<string, ProdWritingQuestionDoc>()
    for (const p of prodDocs) {
      if (typeof p.contentHash === 'string' && p.contentHash) {
        prodByHash.set(p.contentHash, p)
      }
    }

    const plan = buildSyncPlan(devDocs, prodByHash)
    const overlap = buildSourceUrlOverlapReport(plan.inserts, prodDocs)
    const prodTotal = prodDocs.length
    const insertPct = prodTotal > 0 ? Math.round((plan.inserts.length / prodTotal) * 100) : 0

    console.log(JSON.stringify({
      read: devDocs.length,
      wouldInsert: plan.inserts.length,
      wouldUpdate: plan.updates.length,
      invalid: plan.invalid.length,
      prodOnly: plan.prodOnly.length,
      prodTotal,
      insertPctOfProd: `${insertPct}%`,
      sourceUrlOverlap: overlap.overlapCount,
      overlapSample: overlap.overlapUrls.slice(0, 10),
    }))

    // GO/NO-GO defaults surfaced for the operator (not hard-coded aborts):
    // - wouldInsert > 25% of prod total → likely hash drift; investigate.
    // - sourceUrl overlap > 20 → near-duplicate inserts; investigate.
    if (insertPct > 25) {
      console.log(
        `WARN: wouldInsert = ${insertPct}% of prod total (> 25% default NO-GO threshold).`,
      )
    }
    if (overlap.overlapCount > 20) {
      console.log(
        `WARN: sourceUrl overlap = ${overlap.overlapCount} (> 20 default NO-GO threshold).`,
      )
    }

    if (plan.invalid.length > 0) {
      throw new Error(
        `Migration preflight failed: ${plan.invalid.length} dev docs missing contentHash`,
      )
    }

    if (args.sample && args.sample > 0) {
      const sampleSize = Math.min(args.sample, plan.updates.length)
      for (let i = 0; i < sampleSize; i += 1) {
        const u = plan.updates[i]
        if (!u) break
        console.log(JSON.stringify({
          sample: i + 1,
          contentHash: u.contentHash.slice(0, 10),
          statusBefore: u.prod.status,
          titleBefore: u.prod.title,
          titleAfter: u.doc.title,
          imageUrlHostBefore: hostOf(u.prod.imageUrl),
          imageUrlHostAfter: hostOf(u.doc.imageUrl),
        }))
      }
    }

    if (!config.apply) {
      // Surface whether prod has the unique contentHash index; without it,
      // bulkWrite would silently create duplicates instead of erroring.
      await warnIfUniqueIndexMissing(prodDb)
      console.log(
        `snapshot (for --plan-snapshot on apply): ${JSON.stringify(buildPlanSnapshot(plan))}`,
      )
      console.log('Dry-run complete. Zero writes performed.')
      return
    }

    // Apply: TOCTOU drift gate + bulkWrite.
    const snapshot = config.planSnapshotPath
      ? readPlanSnapshot(config.planSnapshotPath)
      : undefined
    assertPlanMatchesSnapshot(plan, snapshot, config.acceptPlanDrift)

    const ops = toBulkOps(plan, new Date())
    const collection = prodDb.collection(COLLECTION_NAME)

    let upserted = 0
    let matched = 0
    let modified = 0
    let writeErrors = 0
    for (let offset = 0; offset < ops.length; offset += BULK_BATCH_SIZE) {
      const batch = ops.slice(offset, offset + BULK_BATCH_SIZE)
      if (batch.length === 0) continue
      const result = await collection.bulkWrite(batch, { ordered: false })
      upserted += result.upsertedCount
      matched += result.matchedCount
      modified += result.modifiedCount
      writeErrors += result.hasWriteErrors() ? result.getWriteErrors().length : 0
    }

    console.log(JSON.stringify({
      apply: true,
      ops: ops.length,
      upserted,
      matched,
      modified,
      writeErrors,
    }))

    if (writeErrors > 0) {
      throw new Error(
        `Apply produced ${writeErrors} write error(s); catalog may be partially ` +
          'synced — restore from --backup-dir before retrying.',
      )
    }
    if (ops.length > 0 && matched + upserted === 0) {
      throw new Error('Apply produced zero matched/upserted docs; aborting for review')
    }
  } finally {
    await devClient.close().catch(() => undefined)
    await prodClient.close().catch(() => undefined)
  }
}

function hostOf(url: string | undefined): string | undefined {
  if (!url) return undefined
  try {
    return new URL(url).host
  } catch {
    return undefined
  }
}

/**
 * Warn (does not abort) when prod lacks the unique `contentHash` index.
 * Without it, an apply would silently create duplicate docs instead of
 * upserting — the dry-run should surface this before sign-off.
 */
async function warnIfUniqueIndexMissing(db: import('mongodb').Db): Promise<void> {
  try {
    const indexes = await db.collection(COLLECTION_NAME).indexes()
    const hasUnique = indexes.some(
      (idx) =>
        idx.key &&
        idx.key.contentHash === 1 &&
        idx.unique === true,
    )
    if (!hasUnique) {
      console.log(
        'WARN: prod collection has NO unique contentHash index; apply would ' +
          'risk duplicate inserts. Ensure indexes before apply.',
      )
    }
  } catch {
    // Index listing is best-effort during dry-run; do not block the report.
  }
}

// Run only when invoked directly (not when imported by unit tests), matching
// the guard pattern in migrate-vocabulary-cache-phonetic.ts.
if (/migrate-writing-questions-dev-to-prod\.(?:ts|js)$/u.test(process.argv[1] ?? '')) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : 'Migration failed')
    process.exitCode = 1
  })
}

// Exported for unit-test imports of the whitelist/denylist constants only.
export { CONTENT_FIELD_WHITELIST, DENYLIST_FIELDS, DEFAULT_DB_NAME }
