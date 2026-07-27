import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { validateGeneratedGradingResponse } from '../src/grading-generated-response-enforcement.js'
import type { GeneratedGradingResponse } from '../src/grading-contracts.js'

const buildFakeResponse = (overrides?: Partial<GeneratedGradingResponse>): GeneratedGradingResponse => ({
  taskResponse: {
    band: 6,
    description: 'ok',
    strengths: [{ text: 'ok', canUpgradeFurther: false, upgradeHint: '' }],
    weaknesses: ['weak'],
    suggestions: [{ problem: 'p', fix: 'f', explanation: 'e' }],
  },
  coherenceCohesion: {
    band: 6,
    description: 'ok',
    strengths: [{ text: 'ok', canUpgradeFurther: false, upgradeHint: '' }],
    weaknesses: ['weak'],
    suggestions: [{ problem: 'p', fix: 'f', explanation: 'e' }],
  },
  lexicalResource: {
    band: 6,
    description: 'ok',
    strengths: [{ text: 'ok', canUpgradeFurther: false, upgradeHint: '' }],
    weaknesses: ['weak'],
    suggestions: [{ problem: 'p', fix: 'f', explanation: 'e' }],
  },
  grammaticalRange: {
    band: 6,
    description: 'ok',
    strengths: [{ text: 'ok', canUpgradeFurther: false, upgradeHint: '' }],
    weaknesses: ['weak'],
    suggestions: [{ problem: 'p', fix: 'f', explanation: 'e' }],
  },
  errors: [],
  ...overrides,
})

describe('validateGeneratedGradingResponse', () => {
  describe('task2 — always passes', () => {
    it('passes task2 with any error state', () => {
      const response = buildFakeResponse({
        errors: [
          {
            category: 'TEST',
            count: 1,
            examples: [
              {
                text: 'bad text',
                correction: 'bad text',
                explanation: 'test',
                criterion: 'grammaticalRange',
                errorType: 'SVA',
                severity: 'critical',
              },
            ],
          },
        ],
      })
      assert.doesNotThrow(() => validateGeneratedGradingResponse(response, 'task2'))
    })

    it('passes task2 with missing severity field', () => {
      const response = buildFakeResponse({
        errors: [
          {
            category: 'TEST',
            count: 1,
            examples: [
              {
                text: 'bad text',
                correction: 'bad text',
                explanation: '',
                criterion: 'grammaticalRange',
              },
            ],
          },
        ],
      })
      assert.doesNotThrow(() => validateGeneratedGradingResponse(response, 'task2'))
    })
  })

  describe('task1 — critical/major enforcement', () => {
    it('passes critical error with different correction and non-empty explanation', () => {
      const response = buildFakeResponse({
        errors: [
          {
            category: 'SVA',
            count: 1,
            examples: [
              {
                text: 'students is',
                correction: 'students are',
                explanation: 'plural subject needs plural verb',
                criterion: 'grammaticalRange',
                errorType: 'SVA',
                severity: 'critical',
              },
            ],
          },
        ],
      })
      assert.doesNotThrow(() => validateGeneratedGradingResponse(response, 'task1'))
    })

    it('throws for critical error with identical correction and text (normalized)', () => {
      const response = buildFakeResponse({
        errors: [
          {
            category: 'SVA',
            count: 1,
            examples: [
              {
                text: 'students is',
                correction: 'students is',
                explanation: 'test',
                criterion: 'grammaticalRange',
                errorType: 'SVA',
                severity: 'critical',
              },
            ],
          },
        ],
      })
      assert.throws(() => validateGeneratedGradingResponse(response, 'task1'), (err: any) => {
        return err.message.includes('Rewrite required')
      })
    })

    it('throws for critical error with empty explanation', () => {
      const response = buildFakeResponse({
        errors: [
          {
            category: 'SVA',
            count: 1,
            examples: [
              {
                text: 'students is',
                correction: 'students are',
                explanation: '',
                criterion: 'grammaticalRange',
                errorType: 'SVA',
                severity: 'critical',
              },
            ],
          },
        ],
      })
      assert.throws(() => validateGeneratedGradingResponse(response, 'task1'), (err: any) => {
        return err.message.includes('Guidance required')
      })
    })

    it('throws for critical error with whitespace-only explanation', () => {
      const response = buildFakeResponse({
        errors: [
          {
            category: 'SVA',
            count: 1,
            examples: [
              {
                text: 'students is',
                correction: 'students are',
                explanation: '   ',
                criterion: 'grammaticalRange',
                errorType: 'SVA',
                severity: 'critical',
              },
            ],
          },
        ],
      })
      assert.throws(() => validateGeneratedGradingResponse(response, 'task1'), (err: any) => {
        return err.message.includes('Guidance required')
      })
    })

    it('passes major error with different correction and explanation', () => {
      const response = buildFakeResponse({
        errors: [
          {
            category: 'TENSE',
            count: 1,
            examples: [
              {
                text: 'I go',
                correction: 'I went',
                explanation: 'past tense required',
                criterion: 'grammaticalRange',
                errorType: 'SVA',
                severity: 'major',
              },
            ],
          },
        ],
      })
      assert.doesNotThrow(() => validateGeneratedGradingResponse(response, 'task1'))
    })

    it('throws for major error with identical text and correction', () => {
      const response = buildFakeResponse({
        errors: [
          {
            category: 'TENSE',
            count: 1,
            examples: [
              {
                text: 'I go',
                correction: 'I go',
                explanation: 'test',
                criterion: 'grammaticalRange',
                errorType: 'SVA',
                severity: 'major',
              },
            ],
          },
        ],
      })
      assert.throws(() => validateGeneratedGradingResponse(response, 'task1'), (err: any) => {
        return err.message.includes('Rewrite required')
      })
    })

    it('ignores minor error even with identical text and correction', () => {
      const response = buildFakeResponse({
        errors: [
          {
            category: 'PREPOSITION',
            count: 1,
            examples: [
              {
                text: 'on it',
                correction: 'on it',
                explanation: '',
                criterion: 'grammaticalRange',
                errorType: 'SVA',
                severity: 'minor',
              },
            ],
          },
        ],
      })
      assert.doesNotThrow(() => validateGeneratedGradingResponse(response, 'task1'))
    })

    it('ignores low severity error', () => {
      const response = buildFakeResponse({
        errors: [
          {
            category: 'OTHER',
            count: 1,
            examples: [
              {
                text: 'something',
                correction: 'something',
                explanation: '',
                criterion: 'grammaticalRange',
                errorType: 'SVA',
                severity: 'low',
              },
            ],
          },
        ],
      })
      assert.doesNotThrow(() => validateGeneratedGradingResponse(response, 'task1'))
    })

    it('throws when Task 1 error is missing errorType', () => {
      const response = buildFakeResponse({
        errors: [
          {
            category: 'TEST',
            count: 1,
            examples: [
              {
                text: 'test',
                correction: 'fixed',
                explanation: 'needed',
                criterion: 'grammaticalRange',
                severity: 'minor',
              },
            ],
          },
        ],
      })
      assert.throws(() => validateGeneratedGradingResponse(response, 'task1'), (err: any) => {
        return err.message.includes('errorType required')
      })
    })

    it('throws when Task 1 error has errorType but no severity', () => {
      const response = buildFakeResponse({
        errors: [
          {
            category: 'TEST',
            count: 1,
            examples: [
              {
                text: 'test',
                correction: 'fixed',
                explanation: 'needed',
                criterion: 'grammaticalRange',
                errorType: 'SVA',
              },
            ],
          },
        ],
      })
      assert.throws(() => validateGeneratedGradingResponse(response, 'task1'), (err: any) => {
        return err.message.includes('severity required')
      })
    })

    it('normalizes whitespace: multiple spaces collapse', () => {
      const response = buildFakeResponse({
        errors: [
          {
            category: 'SVA',
            count: 1,
            examples: [
              {
                text: 'students   is',
                correction: 'students is',
                explanation: 'test',
                criterion: 'grammaticalRange',
                errorType: 'SVA',
                severity: 'critical',
              },
            ],
          },
        ],
      })
      assert.throws(() => validateGeneratedGradingResponse(response, 'task1'), (err: any) => {
        return err.message.includes('Rewrite required')
      })
    })

    it('normalizes case: uppercase and lowercase compare as same', () => {
      const response = buildFakeResponse({
        errors: [
          {
            category: 'SVA',
            count: 1,
            examples: [
              {
                text: 'STUDENTS IS',
                correction: 'students is',
                explanation: 'test',
                criterion: 'grammaticalRange',
                errorType: 'SVA',
                severity: 'critical',
              },
            ],
          },
        ],
      })
      assert.throws(() => validateGeneratedGradingResponse(response, 'task1'), (err: any) => {
        return err.message.includes('Rewrite required')
      })
    })

    it('normalizes NFKC: composed and decomposed unicode compare as same', () => {
      const composed = 'café' // NFC: é as single character
      const decomposed = 'café' // NFD: e + combining accent
      const response = buildFakeResponse({
        errors: [
          {
            category: 'TEST',
            count: 1,
            examples: [
              {
                text: composed,
                correction: decomposed,
                explanation: 'test',
                criterion: 'grammaticalRange',
                errorType: 'SVA',
                severity: 'critical',
              },
            ],
          },
        ],
      })
      // Both normalize to the same value; should throw "rewrite required" if they are identical
      assert.throws(() => validateGeneratedGradingResponse(response, 'task1'), (err: any) => {
        return err.message.includes('Rewrite required')
      })
    })

    it('throws with error span in message for critical violation', () => {
      const response = buildFakeResponse({
        errors: [
          {
            category: 'SVA',
            count: 1,
            examples: [
              {
                text: 'students is',
                correction: 'students is',
                explanation: 'test',
                criterion: 'grammaticalRange',
                errorType: 'SVA',
                severity: 'critical',
              },
            ],
          },
        ],
      })
      assert.throws(() => validateGeneratedGradingResponse(response, 'task1'), (err: any) => {
        const msg = err.message
        return msg.includes('students is') && msg.includes('Rewrite required')
      })
    })

    it('throws with error span in message for guidance violation', () => {
      const response = buildFakeResponse({
        errors: [
          {
            category: 'TENSE',
            count: 1,
            examples: [
              {
                text: 'I go',
                correction: 'I went',
                explanation: '',
                criterion: 'grammaticalRange',
                errorType: 'SVA',
                severity: 'major',
              },
            ],
          },
        ],
      })
      assert.throws(() => validateGeneratedGradingResponse(response, 'task1'), (err: any) => {
        const msg = err.message
        return msg.includes('I go') && msg.includes('Guidance required')
      })
    })

    it('passes multiple critical errors all with valid rewrites and guidance', () => {
      const response = buildFakeResponse({
        errors: [
          {
            category: 'SVA',
            count: 1,
            examples: [
              {
                text: 'students is',
                correction: 'students are',
                explanation: 'plural',
                criterion: 'grammaticalRange',
                errorType: 'SVA',
                severity: 'critical',
              },
              {
                text: 'he have',
                correction: 'he has',
                explanation: 'third person',
                criterion: 'grammaticalRange',
                errorType: 'SVA',
                severity: 'critical',
              },
            ],
          },
        ],
      })
      assert.doesNotThrow(() => validateGeneratedGradingResponse(response, 'task1'))
    })

    it('throws on first critical error violation in multi-error category', () => {
      const response = buildFakeResponse({
        errors: [
          {
            category: 'SVA',
            count: 2,
            examples: [
              {
                text: 'students is',
                correction: 'students is',
                explanation: 'test',
                criterion: 'grammaticalRange',
                errorType: 'SVA',
                severity: 'critical',
              },
              {
                text: 'he have',
                correction: 'he has',
                explanation: 'valid',
                criterion: 'grammaticalRange',
                errorType: 'SVA',
                severity: 'critical',
              },
            ],
          },
        ],
      })
      assert.throws(() => validateGeneratedGradingResponse(response, 'task1'), (err: any) => {
        return err.message.includes('Rewrite required') && err.message.includes('students is')
      })
    })

    it('throws with leading/trailing whitespace trim normalized', () => {
      const response = buildFakeResponse({
        errors: [
          {
            category: 'SVA',
            count: 1,
            examples: [
              {
                text: '  students is  ',
                correction: 'students is',
                explanation: 'test',
                criterion: 'grammaticalRange',
                errorType: 'SVA',
                severity: 'critical',
              },
            ],
          },
        ],
      })
      assert.throws(() => validateGeneratedGradingResponse(response, 'task1'), (err: any) => {
        return err.message.includes('Rewrite required')
      })
    })
  })

  describe('error types', () => {
    it('validates against unknown error type gracefully', () => {
      const response = buildFakeResponse({
        errors: [
          {
            category: 'UNKNOWN_TYPE',
            count: 1,
            examples: [
              {
                text: 'test',
                correction: 'fixed',
                explanation: 'explanation',
                criterion: 'grammaticalRange',
                errorType: 'SVA',
                severity: 'critical',
              },
            ],
          },
        ],
      })
      assert.doesNotThrow(() => validateGeneratedGradingResponse(response, 'task1'))
    })
  })
})
