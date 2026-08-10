import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { Collection } from 'mongodb'
import { createWritingQuestionRepositoryFromCollection } from './writing-question-repository'
import { createWritingQuestionContentHash } from './create-writing-question-content-hash'
import { normalizeWritingQuestionRecord } from './normalize-writing-question-record'
import type { WritingQuestionDocument } from './build-writing-question-document'

// Unit test (no real Mongo): verifies the bulkWrite `$set` payload shape
// directly, in particular the correction that `sourceImageUrl` must be
// OMITTED from `$set` when the record doesn't have one — not sent as
// `undefined` (which the Mongo driver would otherwise serialize as `null`
// and wipe out a previously migrated R2 record during a transient R2
// outage).
function hashedRecord(overrides: { sourceImageUrl?: string; imageUrl?: string } = {}) {
  const normalized = normalizeWritingQuestionRecord(
    {
      imageUrl: overrides.imageUrl,
      prompt: 'The chart shows weekly library visits.',
      sourceImageUrl: overrides.sourceImageUrl,
      task: 'Task 1',
      title: 'Library visits',
      type: 'line graph',
    },
    'youpass-weekly',
  )
  return { ...normalized, contentHash: createWritingQuestionContentHash(normalized) }
}

function fakeCollection() {
  const bulkWriteCalls: Array<{ update: { $set: Record<string, unknown> } }[]> = []
  const collection = {
    bulkWrite: async (
      ops: Array<{ updateOne: { update: { $set: Record<string, unknown> } } }>,
    ) => {
      bulkWriteCalls.push(ops.map((op) => op.updateOne))
      return { upsertedCount: ops.length, matchedCount: 0 }
    },
  } as unknown as Collection<WritingQuestionDocument>
  return { bulkWriteCalls, collection }
}

describe('createWritingQuestionRepositoryFromCollection().upsertWritingQuestions', () => {
  it('omits sourceImageUrl from $set when the record has no sourceImageUrl', async () => {
    const { bulkWriteCalls, collection } = fakeCollection()
    const repository = createWritingQuestionRepositoryFromCollection(collection)

    await repository.upsertWritingQuestions([
      hashedRecord({ imageUrl: 'https://example.com/no-source.png' }),
    ])

    const setFields = bulkWriteCalls[0][0].update.$set
    assert.ok(!('sourceImageUrl' in setFields), 'sourceImageUrl key must be absent, not undefined')
  })

  it('includes sourceImageUrl in $set when the record has one', async () => {
    const { bulkWriteCalls, collection } = fakeCollection()
    const repository = createWritingQuestionRepositoryFromCollection(collection)

    await repository.upsertWritingQuestions([
      hashedRecord({
        imageUrl: 'https://cdn.example.com/writing-questions/abc.png',
        sourceImageUrl: 'https://cms.youpass.vn/assets/8be0211a-4cea-4b3a-9c1a-2f6f7a9d4b21',
      }),
    ])

    const setFields = bulkWriteCalls[0][0].update.$set
    assert.equal(
      setFields.sourceImageUrl,
      'https://cms.youpass.vn/assets/8be0211a-4cea-4b3a-9c1a-2f6f7a9d4b21',
    )
  })

  it('still sends imageUrl in $set as-is (unchanged existing behavior)', async () => {
    const { bulkWriteCalls, collection } = fakeCollection()
    const repository = createWritingQuestionRepositoryFromCollection(collection)

    await repository.upsertWritingQuestions([
      hashedRecord({ imageUrl: 'https://example.com/no-source.png' }),
    ])

    const setFields = bulkWriteCalls[0][0].update.$set
    assert.equal(setFields.imageUrl, 'https://example.com/no-source.png')
  })
})
