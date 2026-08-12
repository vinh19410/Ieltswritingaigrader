import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { subCriteriaSchema } from '../src/grading-contracts.js'

describe('subCriteriaSchema', () => {
  it('clamps historical value > 9 down to 9', () => {
    const parsed = subCriteriaSchema.parse({ wordCount: 10 })
    assert.equal(parsed.wordCount, 9)
  })

  it('preserves valid IELTS-band values in range', () => {
    const parsed = subCriteriaSchema.parse({
      wordCount: 9,
      relevanceToPrompt: 8.5,
      positionClarity: 7,
      ideaDevelopment: 0,
    })
    assert.equal(parsed.wordCount, 9)
    assert.equal(parsed.relevanceToPrompt, 8.5)
    assert.equal(parsed.positionClarity, 7)
    assert.equal(parsed.ideaDevelopment, 0)
  })

  it('rejects negative values', () => {
    assert.throws(() => subCriteriaSchema.parse({ wordCount: -1 }))
  })

  it('rejects non-numeric values (contract stays typed)', () => {
    assert.throws(() => subCriteriaSchema.parse({ wordCount: 'nine' }))
  })

  it('handles empty object', () => {
    const parsed = subCriteriaSchema.parse({})
    assert.deepEqual(parsed, {})
  })
})
