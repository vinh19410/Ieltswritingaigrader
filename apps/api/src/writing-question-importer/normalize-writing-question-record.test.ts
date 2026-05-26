import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  normalizeWritingQuestionRecord,
  WritingQuestionRecordValidationError,
} from './normalize-writing-question-record.js'

describe('normalizeWritingQuestionRecord', () => {
  it('normalizes Task 1 records', () => {
    const record = normalizeWritingQuestionRecord(
      {
        prompt: '  The chart shows local transport use.  ',
        tags: [' chart ', '', 123],
        task: 'Writing Task 1',
        title: '  Transport chart  ',
        type: '  bar chart  ',
      },
      'manual-export',
    )

    assert.equal(record.task, 'task1')
    assert.equal(record.status, 'draft')
    assert.equal(record.prompt, 'The chart shows local transport use.')
    assert.deepEqual(record.tags, ['chart'])
  })

  it('normalizes Task 2 records', () => {
    const record = normalizeWritingQuestionRecord(
      {
        prompt: 'Some people prefer remote work. Discuss both views.',
        task: '2',
        title: 'Remote work',
        type: 'discussion',
      },
      'manual-export',
    )

    assert.equal(record.task, 'task2')
  })

  it('rejects missing required fields', () => {
    assert.throws(
      () =>
        normalizeWritingQuestionRecord(
          {
            task: 'Task 1',
            title: 'Missing prompt',
            type: 'chart',
          },
          'manual-export',
        ),
      WritingQuestionRecordValidationError,
    )
  })
})
