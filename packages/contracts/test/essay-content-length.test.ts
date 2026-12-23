import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { ESSAY_CONTENT_MAX_LENGTH, essaySubmissionSchema } from '../src/grading-contracts.js'

describe('essay content length', () => {
  const accepts = (length: number) =>
    essaySubmissionSchema.safeParse({
      content: 'a'.repeat(length),
      question: 'Discuss both views.',
      task: 'task2',
      type: 'discussion',
    }).success

  it('accepts exactly the published limit and nothing longer', () => {
    assert.equal(ESSAY_CONTENT_MAX_LENGTH, 5000)
    assert.equal(accepts(ESSAY_CONTENT_MAX_LENGTH), true)
    assert.equal(accepts(ESSAY_CONTENT_MAX_LENGTH + 1), false)
  })
})
