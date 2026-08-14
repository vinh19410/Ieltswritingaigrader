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
  describe('task2 — ignores error-level rules but requires logic + sentence feedback', () => {
    // A valid Task 2 reply must carry the two examiner-feedback blocks. Task 2
    // skips the Task 1 span-level enforcement, so error state is irrelevant.
    const task2Feedback: Partial<GeneratedGradingResponse> = {
      logicAnalysis: [
        { currentLogic: 'jumps to conclusion', problem: 'no support', recommendedLogic: 'add evidence', flawType: 'Slippery Slope' },
      ],
      sentenceCorrections: [
        { original: 'Bad sentence.', problem: 'unclear', criterion: 'grammaticalRange', rewrite: 'Clear sentence.' },
      ],
    }

    it('passes task2 with any error state when feedback blocks are present', () => {
      const response = buildFakeResponse({
        ...task2Feedback,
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

    it('passes task2 with missing severity field when feedback blocks are present', () => {
      const response = buildFakeResponse({
        ...task2Feedback,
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

    it('throws when logicAnalysis is missing', () => {
      const response = buildFakeResponse({
        sentenceCorrections: task2Feedback.sentenceCorrections,
      })
      assert.throws(
        () => validateGeneratedGradingResponse(response, 'task2'),
        /logicAnalysis required/,
      )
    })

    it('throws when logicAnalysis is an empty array', () => {
      const response = buildFakeResponse({
        ...task2Feedback,
        logicAnalysis: [],
      })
      assert.throws(
        () => validateGeneratedGradingResponse(response, 'task2'),
        /logicAnalysis required/,
      )
    })

    it('passes task2 logicAnalysis entries that omit the optional flawType', () => {
      // Legacy stored results and LLM omissions must still validate — flawType
      // is optional for backward compatibility.
      const response = buildFakeResponse({
        ...task2Feedback,
        logicAnalysis: [
          { currentLogic: 'A → B', problem: 'thiếu effect', recommendedLogic: 'A → B → C' },
        ],
      })
      assert.doesNotThrow(() => validateGeneratedGradingResponse(response, 'task2'))
    })

    it('silently drops an off-taxonomy flawType instead of rejecting the grade', () => {
      // A model hallucination outside the fixed eight-label set must not render
      // as an arbitrary UI badge; the schema floormap maps it to undefined.
      const response = buildFakeResponse({
        ...task2Feedback,
        logicAnalysis: [
          { currentLogic: 'A → B', problem: 'gap', recommendedLogic: 'A → B → C', flawType: 'Made Up Flaw' },
        ],
      })
      assert.doesNotThrow(() => validateGeneratedGradingResponse(response, 'task2'))
    })

    it('passes task2 logicAnalysis entries that carry the new anchoring fields', () => {
      // New-field entries must clear enforcement alongside the legacy shape.
      const response = buildFakeResponse({
        ...task2Feedback,
        logicAnalysis: [
          {
            currentLogic: 'A → B',
            problem: 'gap',
            recommendedLogic: 'A → B → C',
            flawType: 'Missing Consequence',
            essayQuote: 'A is true',
            whatChanged: 'Thêm link C.',
            whyClearer: 'Chain mới đủ cause – effect.',
          },
        ],
      })
      assert.doesNotThrow(() => validateGeneratedGradingResponse(response, 'task2'))
    })

    it('throws when sentenceCorrections is missing', () => {
      const response = buildFakeResponse({
        logicAnalysis: task2Feedback.logicAnalysis,
      })
      assert.throws(
        () => validateGeneratedGradingResponse(response, 'task2'),
        /sentenceCorrections required/,
      )
    })

    it('throws when sentenceCorrections is an empty array', () => {
      const response = buildFakeResponse({
        ...task2Feedback,
        sentenceCorrections: [],
      })
      assert.throws(
        () => validateGeneratedGradingResponse(response, 'task2'),
        /sentenceCorrections required/,
      )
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
