import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  buildVocabularyCasFilter,
  isVocabularyCacheMigrationComplete,
  planVocabularyCacheMigration,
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
})
