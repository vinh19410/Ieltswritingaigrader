import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createWritingQuestionContentHash } from './create-writing-question-content-hash.js'
import { normalizeWritingQuestionRecord } from './normalize-writing-question-record.js'

describe('createWritingQuestionContentHash', () => {
  it('is stable across whitespace-only content changes', () => {
    const first = normalizeWritingQuestionRecord(
      {
        prompt: 'The chart shows weekly library visits.',
        sampleAnswer: 'first answer',
        task: 'Task 1',
        title: 'Library visits',
        type: 'line graph',
      },
      'manual-export',
    )
    const second = normalizeWritingQuestionRecord(
      {
        prompt: ' The chart shows   weekly library visits. ',
        sampleAnswer: 'second answer',
        task: 'Task 1',
        title: 'Library visits',
        type: 'line graph',
      },
      'manual-export',
    )

    assert.equal(
      createWritingQuestionContentHash(first),
      createWritingQuestionContentHash(second),
    )
  })

  it('changes when the canonical question changes', () => {
    const first = normalizeWritingQuestionRecord(
      {
        prompt: 'The chart shows weekly library visits.',
        task: 'Task 1',
        title: 'Library visits',
        type: 'line graph',
      },
      'manual-export',
    )
    const second = normalizeWritingQuestionRecord(
      {
        prompt: 'The table shows weekly library visits.',
        task: 'Task 1',
        title: 'Library visits',
        type: 'table',
      },
      'manual-export',
    )

    assert.notEqual(
      createWritingQuestionContentHash(first),
      createWritingQuestionContentHash(second),
    )
  })
})
