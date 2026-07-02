import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { GRADING_EVAL_MAX_COMPLETION_TOKENS } from './call-grading-model'

describe('callGradingModel', () => {
  it('allows enough completion tokens for enriched grading JSON', () => {
    assert.equal(GRADING_EVAL_MAX_COMPLETION_TOKENS, 8000)
  })
})
