import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { buildWritingQuestionDocument } from './build-writing-question-document.js'
import { createWritingQuestionContentHash } from './create-writing-question-content-hash.js'
import { normalizeWritingQuestionRecord } from './normalize-writing-question-record.js'

describe('buildWritingQuestionDocument', () => {
  it('always builds draft documents', () => {
    const normalized = normalizeWritingQuestionRecord(
      {
        prompt: 'Some people support city cycling lanes. Discuss both views.',
        sampleAnswer: 'Internal draft sample only.',
        task: 'Task 2',
        title: 'Cycling lanes',
        type: 'discussion',
      },
      'manual-export',
    )
    const record = {
      ...normalized,
      contentHash: createWritingQuestionContentHash(normalized),
    }
    const now = new Date('2026-05-25T00:00:00.000Z')
    const document = buildWritingQuestionDocument(record, now)

    assert.equal(document.status, 'draft')
    assert.equal(document.createdAt, now)
    assert.equal(document.updatedAt, now)
    assert.equal(document.sampleAnswer, 'Internal draft sample only.')
  })
})
