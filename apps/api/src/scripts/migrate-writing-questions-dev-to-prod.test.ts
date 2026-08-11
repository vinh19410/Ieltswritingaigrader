import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  assertBackupDir,
  assertPlanMatchesSnapshot,
  buildPlanSnapshot,
  buildSourceUrlOverlapReport,
  buildSyncPlan,
  CONTENT_FIELD_WHITELIST,
  DENYLIST_FIELDS,
  parseMongoHost,
  toBulkOps,
  validateRuntimeConfig,
  type DevWritingQuestionDoc,
  type PlanSnapshot,
  type ProdWritingQuestionDoc,
} from './migrate-writing-questions-dev-to-prod'

const FIXED_NOW = new Date('2026-08-11T00:00:00Z')

function makeDevDoc(overrides: Partial<DevWritingQuestionDoc> = {}): DevWritingQuestionDoc {
  return {
    _id: 'dev-1',
    contentHash: 'hash-a',
    task: 'task1',
    type: 'ielts',
    title: 'Task 1 Chart',
    prompt: 'Describe the chart.',
    imageUrl: 'https://r2.example.com/img-a.png',
    sourceImageUrl: 'https://youpass.example.com/img-a.png',
    sourceUrl: 'https://youpass.example.com/q/1',
    sourceName: 'YouPass',
    tags: ['chart'],
    difficulty: 'medium',
    sampleAnswer: 'Sample answer.',
    rawPayload: { source: 'youpass' },
    ...overrides,
  }
}

function makeProdDoc(overrides: Partial<ProdWritingQuestionDoc> = {}): ProdWritingQuestionDoc {
  return {
    _id: 'prod-1',
    contentHash: 'hash-a',
    status: 'published',
    createdAt: new Date('2026-01-01T00:00:00Z'),
    sampleEssay: 'cached essay',
    sampleEssayFrameworks: { intro: '...' },
    writingGuide: { tips: [] },
    imageUrl: 'https://old.example.com/img-a.png',
    sourceUrl: 'https://youpass.example.com/q/1',
    title: 'Task 1 Chart (old title)',
    ...overrides,
  }
}

describe('writing questions dev→prod sync planner', () => {
  describe('buildSyncPlan', () => {
    it('classifies hashes present in prod as updates and absent as inserts', () => {
      const devDocs = [
        makeDevDoc({ contentHash: 'hash-a' }),
        makeDevDoc({ contentHash: 'hash-b', _id: 'dev-2' }),
      ]
      const prodByHash = new Map([
        ['hash-a', makeProdDoc({ contentHash: 'hash-a' })],
      ])

      const plan = buildSyncPlan(devDocs, prodByHash)

      assert.equal(plan.inserts.length, 1)
      assert.equal(plan.updates.length, 1)
      assert.equal(plan.invalid.length, 0)
      assert.equal(plan.prodOnly.length, 0)
      assert.equal(plan.inserts[0]?.contentHash, 'hash-b')
      assert.equal(plan.updates[0]?.contentHash, 'hash-a')
    })

    it('rejects dev docs missing contentHash as invalid', () => {
      const devDocs = [
        makeDevDoc({ contentHash: '' }),
        makeDevDoc({ contentHash: 'hash-a' }),
      ]
      const prodByHash = new Map()

      const plan = buildSyncPlan(devDocs, prodByHash)

      assert.equal(plan.invalid.length, 1)
      assert.equal(plan.inserts.length, 1)
    })

    it('records prod-only hashes for operator awareness (never plans delete)', () => {
      const devDocs = [makeDevDoc({ contentHash: 'hash-a' })]
      const prodByHash = new Map([
        ['hash-a', makeProdDoc({ contentHash: 'hash-a' })],
        ['hash-orphan', makeProdDoc({ contentHash: 'hash-orphan' })],
      ])

      const plan = buildSyncPlan(devDocs, prodByHash)

      assert.deepEqual(plan.prodOnly, ['hash-orphan'])
      assert.equal(plan.inserts.length, 0)
      assert.equal(plan.updates.length, 1)
    })
  })

  describe('toBulkOps — denylist + omit-undefined', () => {
    it('never puts status/_id/createdAt/sampleEssay*/writingGuide into $set', () => {
      const devDocs = [
        makeDevDoc({
          contentHash: 'hash-a',
          // dev doc carries cache-looking fields that must NEVER be copied
          // (typed as unknown extras on the dev doc surface for the test)
          ...({
            status: 'published',
            createdAt: new Date('2020-01-01T00:00:00Z'),
            _id: 'dev-original',
            sampleEssay: 'dev cached essay',
            sampleEssayFrameworks: { dev: true },
            writingGuide: { dev: true },
          } as Partial<DevWritingQuestionDoc>),
        }),
      ]
      const prodByHash = new Map([
        ['hash-a', makeProdDoc({ contentHash: 'hash-a' })],
      ])
      const plan = buildSyncPlan(devDocs, prodByHash)
      const ops = toBulkOps(plan, FIXED_NOW)

      assert.equal(ops.length, 1)
      const update = ops[0]?.updateOne?.update as Record<string, unknown>
      const setFields = update.$set as Record<string, unknown>

      // Denylist fields must never appear in $set
      assert.equal('status' in setFields, false)
      assert.equal('_id' in setFields, false)
      assert.equal('createdAt' in setFields, false)
      assert.equal('sampleEssay' in setFields, false)
      assert.equal('sampleEssayFrameworks' in setFields, false)
      assert.equal('writingGuide' in setFields, false)

      // Status only allowed in $setOnInsert (and only as 'draft')
      const setOnInsert = update.$setOnInsert as Record<string, unknown>
      assert.equal(setOnInsert.status, 'draft')
    })

    it('omits every undefined optional $set key (not just sourceImageUrl)', () => {
      const devDocs = [
        makeDevDoc({
          contentHash: 'hash-b',
          imageUrl: undefined,
          sourceImageUrl: undefined,
          sourceUrl: undefined,
          difficulty: undefined,
          sampleAnswer: undefined,
          tags: [],
        }),
      ]
      const prodByHash = new Map<string, ProdWritingQuestionDoc>()

      const plan = buildSyncPlan(devDocs, prodByHash)
      const ops = toBulkOps(plan, FIXED_NOW)
      const setFields = (ops[0]?.updateOne?.update as Record<string, unknown>).$set as Record<
        string,
        unknown
      >

      assert.equal('imageUrl' in setFields, false)
      assert.equal('sourceImageUrl' in setFields, false)
      assert.equal('sourceUrl' in setFields, false)
      assert.equal('difficulty' in setFields, false)
      assert.equal('sampleAnswer' in setFields, false)
      // Empty array tags is a real value and must be kept
      assert.deepEqual(setFields.tags, [])
      // Required string fields stay
      assert.equal(setFields.title, 'Task 1 Chart')
    })

    it('keeps defined optional fields and sets updatedAt to now', () => {
      const devDocs = [
        makeDevDoc({
          contentHash: 'hash-a',
          imageUrl: 'https://r2.example.com/a.png',
          difficulty: 'hard',
        }),
      ]
      const prodByHash = new Map([
        ['hash-a', makeProdDoc({ contentHash: 'hash-a' })],
      ])

      const plan = buildSyncPlan(devDocs, prodByHash)
      const ops = toBulkOps(plan, FIXED_NOW)
      const setFields = (ops[0]?.updateOne?.update as Record<string, unknown>).$set as Record<
        string,
        unknown
      >

      assert.equal(setFields.imageUrl, 'https://r2.example.com/a.png')
      assert.equal(setFields.difficulty, 'hard')
      assert.deepEqual(setFields.updatedAt, FIXED_NOW)
    })

    it('forces insert status to draft even when dev status was published', () => {
      const devDocs = [
        makeDevDoc({
          contentHash: 'hash-new',
          ...({ status: 'published' } as Partial<DevWritingQuestionDoc>),
        }),
      ]
      const prodByHash = new Map<string, ProdWritingQuestionDoc>()

      const plan = buildSyncPlan(devDocs, prodByHash)
      const ops = toBulkOps(plan, FIXED_NOW)
      const setOnInsert = (ops[0]?.updateOne?.update as Record<string, unknown>)
        .$setOnInsert as Record<string, unknown>

      assert.equal(setOnInsert.status, 'draft')
      assert.equal(setOnInsert.contentHash, 'hash-new')
      assert.deepEqual(setOnInsert.createdAt, FIXED_NOW)
    })

    it('builds upsert filter by contentHash only', () => {
      const devDocs = [makeDevDoc({ contentHash: 'hash-a' })]
      const prodByHash = new Map([
        ['hash-a', makeProdDoc({ contentHash: 'hash-a' })],
      ])

      const plan = buildSyncPlan(devDocs, prodByHash)
      const ops = toBulkOps(plan, FIXED_NOW)

      assert.deepEqual(ops[0]?.updateOne?.filter, { contentHash: 'hash-a' })
      assert.equal(ops[0]?.updateOne?.upsert, true)
    })
  })

  describe('validateRuntimeConfig — host confirmation', () => {
    const base = {
      devUri: 'mongodb+srv://user:pass@dev-cluster-0.abc123.mongodb.net/db?retryWrites=true',
      prodUri: 'mongodb+srv://user:pass@prod-cluster-0.xyz789.mongodb.net/db?retryWrites=true',
      dbName: 'ielts_writing_ai_grader',
      apply: false,
      confirmProdHost: undefined as string | undefined,
      confirmEnv: undefined as string | undefined,
      backupDir: undefined as string | undefined,
    }

    it('accepts a dry-run with dual distinct URIs', () => {
      const cfg = validateRuntimeConfig(base)
      assert.equal(cfg.apply, false)
      assert.notEqual(cfg.devHost, cfg.prodHost)
    })

    it('rejects fallback to single MONGODB_URI for either end', () => {
      assert.throws(
        () =>
          validateRuntimeConfig({
            ...base,
            devUri: undefined,
          }),
        /DEV_MONGODB_URI is required/u,
      )
      assert.throws(
        () =>
          validateRuntimeConfig({
            ...base,
            prodUri: undefined,
          }),
        /PROD_MONGODB_URI is required/u,
      )
    })

    it('rejects identical dev and prod hosts', () => {
      assert.throws(
        () =>
          validateRuntimeConfig({
            ...base,
            prodUri: base.devUri,
          }),
        /must differ/u,
      )
    })

    it('requires exact --confirm-prod-host match on apply (not substring)', () => {
      const exactHost = parseMongoHost(base.prodUri)
      // Substring "mongodb.net" is blocklisted/too-short → must be rejected.
      assert.throws(
        () =>
          validateRuntimeConfig({
            ...base,
            apply: true,
            confirmProdHost: 'mongodb.net',
            confirmEnv: 'YES',
            backupDir: '/tmp/backup',
          }),
        /Refusing --apply/u,
      )
      // A confirm token that is long enough but not blocklisted yet does NOT
      // match the parsed prod host exactly → rejected by the final exact-match
      // gate in main(). validateRuntimeConfig itself still resolves hosts.
      const cfg = validateRuntimeConfig({
        ...base,
        apply: true,
        confirmProdHost: exactHost,
        confirmEnv: 'YES',
        backupDir: '/tmp/backup',
      })
      assert.equal(cfg.apply, true)
      assert.equal(cfg.confirmProdHost, exactHost)
      assert.equal(cfg.prodHost, exactHost)
    })

    it('rejects weak confirm tokens (blocklist)', () => {
      // mongodb.net / localhost / 127.0.0.1 / cluster0 are all either too short
      // or blocklisted; every one must be rejected before apply proceeds.
      for (const weak of ['mongodb.net', 'localhost', '127.0.0.1', 'cluster0']) {
        assert.throws(
          () =>
            validateRuntimeConfig({
              ...base,
              apply: true,
              confirmProdHost: weak,
              confirmEnv: 'YES',
              backupDir: '/tmp/backup',
            }),
          /Refusing --apply/u,
          `expected rejection for weak token: ${weak}`,
        )
      }
    })

    it('rejects confirm host equal to dev host', () => {
      const devHost = parseMongoHost(base.devUri)
      assert.throws(
        () =>
          validateRuntimeConfig({
            ...base,
            apply: true,
            confirmProdHost: devHost,
            confirmEnv: 'YES',
            backupDir: '/tmp/backup',
          }),
          /must differ|rejected|exactly/u,
      )
    })

    it('requires CONFIRM_PROD_SYNC=YES on apply', () => {
      const exactHost = parseMongoHost(base.prodUri)
      assert.throws(
        () =>
          validateRuntimeConfig({
            ...base,
            apply: true,
            confirmProdHost: exactHost,
            confirmEnv: 'NO',
            backupDir: '/tmp/backup',
          }),
        /CONFIRM_PROD_SYNC/u,
      )
    })

    it('requires --backup-dir on apply', () => {
      const exactHost = parseMongoHost(base.prodUri)
      assert.throws(
        () =>
          validateRuntimeConfig({
            ...base,
            apply: true,
            confirmProdHost: exactHost,
            confirmEnv: 'YES',
            backupDir: undefined,
          }),
        /backup-dir/u,
      )
    })
  })

  describe('assertBackupDir', () => {
    it('throws when directory does not exist', () => {
      assert.throws(
        () => assertBackupDir('/definitely/not/a/real/path/xyz123'),
        /backup-dir.*not found|exists|ENOENT/u,
      )
    })

    it('throws when directory exists but has no writing_questions dump artifact', () => {
      const tmpDir = globalThis.process.cwd() // repo root has no bson
      assert.throws(
        () => assertBackupDir(tmpDir),
        /writing_questions|bson|empty|non-empty/u,
      )
    })
  })

  describe('whitelist / denylist contract guards', () => {
    it('whitelist and denylist are disjoint', () => {
      const intersection = CONTENT_FIELD_WHITELIST.filter((f) =>
        (DENYLIST_FIELDS as readonly string[]).includes(f),
      )
      assert.deepEqual(intersection, [])
    })

    it('omits null optional values too (BSON null wipe guard)', () => {
      // Legacy dev docs may carry literal null for optional fields from older
      // imports; null must be treated like undefined and omitted from $set.
      const devDocs = [
        makeDevDoc({
          contentHash: 'h-nulls',
          imageUrl: null as unknown as undefined,
          sourceImageUrl: null as unknown as undefined,
          sourceUrl: null as unknown as undefined,
          difficulty: null as unknown as undefined,
          sampleAnswer: null as unknown as undefined,
          tags: [],
        }),
      ]
      const plan = buildSyncPlan(devDocs, new Map())
      const ops = toBulkOps(plan, FIXED_NOW)
      const setFields = (ops[0]?.updateOne?.update as Record<string, unknown>).$set as Record<
        string,
        unknown
      >

      assert.equal('imageUrl' in setFields, false)
      assert.equal('sourceImageUrl' in setFields, false)
      assert.equal('sourceUrl' in setFields, false)
      assert.equal('difficulty' in setFields, false)
      assert.equal('sampleAnswer' in setFields, false)
      // Empty array tags is a real value and stays
      assert.deepEqual(setFields.tags, [])
    })

    it('sets importedAt on insert (schema contract with importer)', () => {
      const devDocs = [makeDevDoc({ contentHash: 'h-new' })]
      const plan = buildSyncPlan(devDocs, new Map())
      const ops = toBulkOps(plan, FIXED_NOW)
      const setOnInsert = (ops[0]?.updateOne?.update as Record<string, unknown>)
        .$setOnInsert as Record<string, unknown>

      assert.deepEqual(setOnInsert.importedAt, FIXED_NOW)
      assert.deepEqual(setOnInsert.createdAt, FIXED_NOW)
      assert.equal(setOnInsert.status, 'draft')
    })

    it('never puts importedAt into $set on update (preserve prod audit)', () => {
      const devDocs = [makeDevDoc({ contentHash: 'h-a' })]
      const prodByHash = new Map([
        ['h-a', makeProdDoc({ contentHash: 'h-a' })],
      ])
      const plan = buildSyncPlan(devDocs, prodByHash)
      const ops = toBulkOps(plan, FIXED_NOW)
      const setFields = (ops[0]?.updateOne?.update as Record<string, unknown>).$set as Record<
        string,
        unknown
      >

      assert.equal('importedAt' in setFields, false)
    })
  })

  describe('plan snapshot drift gate', () => {
    it('buildPlanSnapshot captures counts', () => {
      const plan = buildSyncPlan(
        [
          makeDevDoc({ contentHash: 'h1' }),
          makeDevDoc({ contentHash: 'h2', _id: 'd2' }),
        ],
        new Map([['h1', makeProdDoc({ contentHash: 'h1' })]]),
      )
      const snapshot = buildPlanSnapshot(plan)
      assert.equal(snapshot.inserts, 1)
      assert.equal(snapshot.updates, 1)
      assert.equal(snapshot.prodOnly, 0)
      assert.equal(snapshot.invalid, 0)
      assert.equal(typeof snapshot.capturedAt, 'number')
    })

    it('passes silently when counts match snapshot', () => {
      const plan = buildSyncPlan([makeDevDoc({ contentHash: 'h1' })], new Map())
      const snapshot = buildPlanSnapshot(plan)
      assertPlanMatchesSnapshot(plan, snapshot, false) // no throw
    })

    it('aborts on drift when --accept-plan-drift is not set', () => {
      const plan = buildSyncPlan([makeDevDoc({ contentHash: 'h1' })], new Map())
      const snapshot: PlanSnapshot = { inserts: 5, updates: 0, prodOnly: 0, invalid: 0 }
      assert.throws(
        () => assertPlanMatchesSnapshot(plan, snapshot, false),
        /plan drifted from snapshot/u,
      )
    })

    it('warns but proceeds when --accept-plan-drift is set', () => {
      const plan = buildSyncPlan([makeDevDoc({ contentHash: 'h1' })], new Map())
      const snapshot: PlanSnapshot = { inserts: 5, updates: 0, prodOnly: 0, invalid: 0 }
      assertPlanMatchesSnapshot(plan, snapshot, true) // no throw
    })

    it('no-ops when snapshot is undefined (no prior dry-run)', () => {
      const plan = buildSyncPlan([makeDevDoc({ contentHash: 'h1' })], new Map())
      assertPlanMatchesSnapshot(plan, undefined, false) // no throw
    })
  })

  describe('buildSourceUrlOverlapReport', () => {
    function wrapInsert(doc: DevWritingQuestionDoc): { doc: DevWritingQuestionDoc } {
      return { doc }
    }

    it('flags would-insert dev docs whose sourceUrl also exists on a prod published doc', () => {
      const inserts = [
        wrapInsert(
          makeDevDoc({
            contentHash: 'hash-new',
            sourceUrl: 'https://youpass.example.com/q/shared',
          }),
        ),
        wrapInsert(
          makeDevDoc({
            contentHash: 'hash-other',
            _id: 'dev-2',
            sourceUrl: 'https://youpass.example.com/q/only-dev',
          }),
        ),
      ]
      const prodDocs = [
        makeProdDoc({
          contentHash: 'hash-old',
          status: 'published',
          sourceUrl: 'https://youpass.example.com/q/shared',
        }),
        makeProdDoc({
          contentHash: 'hash-draft',
          _id: 'prod-2',
          status: 'draft',
          sourceUrl: 'https://youpass.example.com/q/shared',
        }),
      ]

      const report = buildSourceUrlOverlapReport(inserts, prodDocs)

      // Overlap counts distinct sourceUrls that appear on BOTH a would-insert
      // AND at least one prod published doc (hash-drift signal).
      assert.equal(report.overlapCount, 1)
      assert.deepEqual(report.overlapUrls, ['https://youpass.example.com/q/shared'])
    })

    it('reports zero overlap when would-inserts have no prod sourceUrl in common', () => {
      const inserts = [
        wrapInsert(makeDevDoc({ contentHash: 'h1', sourceUrl: 'https://a.example.com/1' })),
      ]
      const prodDocs = [
        makeProdDoc({ contentHash: 'h2', sourceUrl: 'https://b.example.com/2' }),
      ]

      const report = buildSourceUrlOverlapReport(inserts, prodDocs)
      assert.equal(report.overlapCount, 0)
    })

    it('ignores undefined sourceUrls on either side', () => {
      const inserts = [wrapInsert(makeDevDoc({ contentHash: 'h1', sourceUrl: undefined }))]
      const prodDocs = [makeProdDoc({ contentHash: 'h2', sourceUrl: undefined })]

      const report = buildSourceUrlOverlapReport(inserts, prodDocs)
      assert.equal(report.overlapCount, 0)
    })
  })
})
