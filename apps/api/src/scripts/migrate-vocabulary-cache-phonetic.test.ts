import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  applyVocabularyCacheMigration,
  buildVocabularyCasFilter,
  isVocabularyCacheMigrationComplete,
  planVocabularyCacheMigration,
  validateVocabularyMigrationRuntimeConfig,
} from './migrate-vocabulary-cache-phonetic'

describe('vocabulary cache migration planner', () => {
  it('migrates legacy-only and canonical-only values without regeneration', () => {
    const plan = planVocabularyCacheMigration([
      { _id: 'legacy', ipa: 'fəˈnet.ɪk' },
      { _id: 'canonical', phonetic: '//fəˈnet.ɪk//' },
    ])

    assert.equal(plan.invalid.length, 0)
    assert.equal(plan.updates.length, 2)
    assert.equal(plan.updates[0]?.source, 'legacy')
    assert.equal(plan.updates[0]?.normalizedPhonetic, '/fəˈnet.ɪk/')
    assert.equal(plan.updates[1]?.source, 'phonetic')
  })

  it('prefers canonical phonetic and counts conflicts', () => {
    const plan = planVocabularyCacheMigration([
      { _id: 'conflict', ipa: '/old/', phonetic: '/new/' },
    ])

    assert.deepEqual(plan.conflicts, ['conflict'])
    assert.equal(plan.updates[0]?.normalizedPhonetic, '/new/')
  })

  it('falls back to a valid legacy value when canonical data is invalid', () => {
    const plan = planVocabularyCacheMigration([
      { _id: 'fallback', ipa: '/valid/', phonetic: '//' },
    ])

    assert.equal(plan.invalid.length, 0)
    assert.equal(plan.updates[0]?.source, 'legacy')
    assert.equal(plan.updates[0]?.normalizedPhonetic, '/valid/')
  })

  it('blocks writes for documents with no usable pronunciation', () => {
    const plan = planVocabularyCacheMigration([
      { _id: 'invalid', phonetic: '//', ipa: ' ' },
      { _id: 'valid', ipa: '/ok/' },
    ])

    assert.deepEqual(plan.invalid, ['invalid'])
    assert.equal(plan.updates.length, 1)
  })

  it('treats canonical documents as idempotent after legacy removal', () => {
    const plan = planVocabularyCacheMigration([{ _id: 'done', phonetic: '/ok/' }])

    assert.equal(plan.updates.length, 0)
    assert.equal(plan.unchanged, 1)
    assert.equal(isVocabularyCacheMigrationComplete(plan), true)
  })

  it('rejects verification when a new invalid or legacy document appears', () => {
    const invalidPlan = planVocabularyCacheMigration([{ _id: 'new-invalid', phonetic: '//' }])
    const legacyPlan = planVocabularyCacheMigration([{ _id: 'new-legacy', ipa: '/ok/' }])

    assert.equal(isVocabularyCacheMigrationComplete(invalidPlan), false)
    assert.equal(isVocabularyCacheMigrationComplete(legacyPlan), false)
  })

  it('builds compare-and-set filters for both present and missing fields', () => {
    const filter = buildVocabularyCasFilter({
      id: 'doc',
      normalizedPhonetic: '/ok/',
      originalPhonetic: 'ok',
      originalLegacy: 'old',
      hasPhonetic: true,
      hasLegacy: true,
      source: 'phonetic',
      conflict: true,
    })

    assert.deepEqual(filter, {
      $and: [
        { _id: 'doc' },
        { $and: [{ phonetic: { $exists: true } }, { phonetic: { $eq: 'ok' } }] },
        { $and: [{ ipa: { $exists: true } }, { ipa: { $eq: 'old' } }] },
      ],
    })
  })

  it('accepts an explicitly confirmed production database name', () => {
    assert.deepEqual(validateVocabularyMigrationRuntimeConfig({
      uri: 'mongodb://mongodb:27017',
      dbName: 'ielts_writing_ai_grader',
      apply: true,
      confirmDb: 'ielts_writing_ai_grader',
    }), {
      uri: 'mongodb://mongodb:27017',
      dbName: 'ielts_writing_ai_grader',
    })
  })

  it('rejects apply when the explicit database confirmation differs', () => {
    assert.throws(() => validateVocabularyMigrationRuntimeConfig({
      uri: 'mongodb://mongodb:27017',
      dbName: 'ielts_writing_ai_grader',
      apply: true,
      confirmDb: 'another_database',
    }), /must exactly match MONGODB_DB_NAME/u)
  })

  it('applies planned writes in bounded batches', async () => {
    const operations: unknown[][] = []
    const collection = {
      async bulkWrite(batch: unknown[]) {
        operations.push(batch)
        return { matchedCount: batch.length, modifiedCount: batch.length }
      },
    }
    const plan = planVocabularyCacheMigration([
      { _id: 'one', ipa: 'wʌn' },
      { _id: 'two', ipa: 'tuː' },
    ])

    const result = await applyVocabularyCacheMigration(collection as never, plan, 1)

    assert.deepEqual(result, { matched: 2, modified: 2 })
    assert.equal(operations.length, 2)
  })

  it('fails closed when a compare-and-set write no longer matches', async () => {
    const collection = {
      async bulkWrite() {
        return { matchedCount: 0, modifiedCount: 0 }
      },
    }
    const plan = planVocabularyCacheMigration([{ _id: 'changed', ipa: 'old' }])

    await assert.rejects(
      applyVocabularyCacheMigration(collection as never, plan),
      /Migration CAS conflict/u,
    )
  })
})
