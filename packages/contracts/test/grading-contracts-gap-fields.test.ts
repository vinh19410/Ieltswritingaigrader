import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { gradingResponseSchema, wordCountWarningSchema } from '../src/grading-contracts.js'

const baseResponse = {
  overallBand: 6.5,
  taskResponse: {
    band: 6.5,
    description: 'ok',
    strengths: ['a', 'b'],
    weaknesses: ['c', 'd'],
    suggestions: ['e', 'f'],
  },
  coherenceCohesion: {
    band: 6,
    description: 'ok',
    strengths: ['a', 'b'],
    weaknesses: ['c', 'd'],
    suggestions: ['e', 'f'],
  },
  lexicalResource: {
    band: 6,
    description: 'ok',
    strengths: ['a', 'b'],
    weaknesses: ['c', 'd'],
    suggestions: ['e', 'f'],
  },
  grammaticalRange: {
    band: 6.5,
    description: 'ok',
    strengths: ['a', 'b'],
    weaknesses: ['c', 'd'],
    suggestions: ['e', 'f'],
  },
  essay: {
    content: 'word '.repeat(120),
    question: 'Discuss both views.',
    task: 'task2' as const,
    type: 'discussion' as const,
  },
  errors: [],
}

describe('grading gap fields', () => {
  it('accepts legacy responses without wordCountWarning or strengthsSummary', () => {
    const result = gradingResponseSchema.safeParse(baseResponse)
    assert.equal(result.success, true, result.success ? '' : result.error.message)
  })

  it('accepts valid strengthsSummary length 5–7', () => {
    const withSummary = {
      ...baseResponse,
      strengthsSummary: ['1', '2', '3', '4', '5'],
      wordCountWarning: {
        status: 'under' as const,
        min: 250,
        count: 200,
        messageVi: 'Thiếu từ',
      },
    }
    const result = gradingResponseSchema.safeParse(withSummary)
    assert.equal(result.success, true, result.success ? '' : result.error.message)
  })

  it('rejects strengthsSummary outside 5–7 when present', () => {
    const tooShort = gradingResponseSchema.safeParse({
      ...baseResponse,
      strengthsSummary: ['1', '2', '3', '4'],
    })
    assert.equal(tooShort.success, false)

    const tooLong = gradingResponseSchema.safeParse({
      ...baseResponse,
      strengthsSummary: ['1', '2', '3', '4', '5', '6', '7', '8'],
    })
    assert.equal(tooLong.success, false)
  })

  it('validates wordCountWarning shape', () => {
    assert.equal(
      wordCountWarningSchema.safeParse({
        status: 'over',
        min: 150,
        max: 220,
        count: 300,
        messageVi: 'Dài',
      }).success,
      true,
    )
    assert.equal(
      wordCountWarningSchema.safeParse({
        status: 'too_short',
        min: 150,
        count: 100,
        messageVi: 'x',
      }).success,
      false,
    )
  })
})
