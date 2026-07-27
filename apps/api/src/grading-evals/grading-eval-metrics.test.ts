import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { computeGradingEvalMetrics } from './grading-eval-metrics'
import type { GradingEvalCase, GradingEvalOutputRow } from './grading-eval-contracts'

describe('computeGradingEvalMetrics', () => {
  it('computes score, reliability, quote, latency, token, and cost metrics', () => {
    const cases = [createCase()]
    const rows = [createSuccessfulRow(), createParseFailureRow()]
    const { details, metrics } = computeGradingEvalMetrics({
      allowUnknownCost: false,
      cases,
      rows,
    })

    assert.equal(details.length, 1)
    assert.equal(details[0]?.overallAbsDelta, 0.5)
    assert.equal(details[0]?.quoteAlignmentRate, 1)

    const metric = metrics[0]
    assert.equal(metric?.requestCount, 2)
    assert.equal(metric?.successfulCount, 1)
    assert.equal(metric?.parseFailureRate, 0.5)
    assert.equal(metric?.providerFailureRate, 0)
    assert.equal(metric?.withinHalfOverallRate, 1)
    assert.equal(metric?.p95LatencyMs, 2000)
    assert.equal(metric?.averageCostUsd, 0.000135)
    assert.equal(metric?.caseCount, 1)
    assert.equal(metric?.missingRunCount, 0)
  })

  it('fails loudly when model pricing is unknown', () => {
    assert.throws(
      () => computeGradingEvalMetrics({
        allowUnknownCost: false,
        cases: [createCase()],
        rows: [{ ...createSuccessfulRow(), metadata: { ...createSuccessfulRow().metadata, model: 'unknown-model' } }],
      }),
      /Missing model pricing/u,
    )
  })

  it('fails loudly for unknown pricing even when every row failed', () => {
    assert.throws(
      () => computeGradingEvalMetrics({
        allowUnknownCost: false,
        cases: [createCase()],
        rows: [{ ...createProviderFailureRow(), metadata: { ...createProviderFailureRow().metadata, model: 'unknown-model' } }],
      }),
      /Missing model pricing/u,
    )
  })

  it('tracks provider failures separately from parse failures', () => {
    const { metrics } = computeGradingEvalMetrics({
      allowUnknownCost: false,
      cases: [createCase()],
      rows: [createProviderFailureRow()],
    })

    assert.equal(metrics[0]?.providerFailureRate, 1)
    assert.equal(metrics[0]?.parseFailureRate, 0)
  })
})

function createCase(): GradingEvalCase {
  return {
    id: 'task2-band6-opinion-001',
    task: 'task2',
    type: 'opinion',
    question: 'Question?',
    essay: 'This sentence has a grammar mistake.',
    target: {
      overallBand: 6,
      taskResponse: 6,
      coherenceCohesion: 6,
      lexicalResource: 6,
      grammaticalRange: 6,
    },
  }
}

function createSuccessfulRow(): GradingEvalOutputRow {
  return {
    metadata: {
      caseId: 'task2-band6-opinion-001',
      model: 'gpt-4o-mini',
      repeatIndex: 0,
      attemptCount: 1,
      latencyMs: 2000,
      promptTokens: 500,
      completionTokens: 100,
      totalTokens: 600,
      finishReason: 'stop',
      parseSuccess: true,
      schemaSuccess: true,
    },
    parsedOutput: {
      overallBand: 6.5,
      taskResponse: createCriteria(6),
      coherenceCohesion: createCriteria(7),
      lexicalResource: createCriteria(6),
      grammaticalRange: createCriteria(7),
      errors: [
        {
          category: 'Grammar',
          count: 1,
          examples: [
            {
              text: 'grammar mistake',
              correction: 'grammatical mistake',
              explanation: 'Synthetic explanation.',
              criterion: 'grammaticalRange' as const,
            },
          ],
        },
      ],
    },
    rawOutput: '{"overallBand":6.5}',
  }
}

function createParseFailureRow(): GradingEvalOutputRow {
  return {
    metadata: {
      caseId: 'task2-band6-opinion-001',
      model: 'gpt-4o-mini',
      repeatIndex: 1,
      attemptCount: 1,
      latencyMs: 1000,
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      finishReason: null,
      parseSuccess: false,
      schemaSuccess: false,
      failureType: 'parse',
      errorMessage: 'Model response was not valid JSON.',
    },
    rawOutput: 'not json',
  }
}

function createProviderFailureRow(): GradingEvalOutputRow {
  return {
    metadata: {
      caseId: 'task2-band6-opinion-001',
      model: 'gpt-4o-mini',
      repeatIndex: 0,
      attemptCount: 2,
      latencyMs: 1000,
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      finishReason: null,
      parseSuccess: false,
      schemaSuccess: false,
      failureType: 'provider',
      errorMessage: 'Connection failed.',
    },
  }
}

function createCriteria(band: number) {
  return {
    band,
    description: 'Synthetic description.',
    strengths: ['Strength one.', 'Strength two.'],
    weaknesses: ['Weakness one.', 'Weakness two.'],
    suggestions: ['Suggestion one.', 'Suggestion two.'],
  }
}

describe('rewritePresenceRate', () => {
  it('computes rate of critical/major errors with different correction', () => {
    const cases = [createCase()]
    const rows = [
      {
        ...createSuccessfulRow(),
        parsedOutput: {
          ...createSuccessfulRow().parsedOutput!,
          errors: [
            {
              category: 'Grammar',
              count: 2,
              examples: [
                {
                  text: 'students is',
                  correction: 'students are',
                  explanation: 'plural',
                  criterion: 'grammaticalRange' as const,
                  severity: 'critical' as const,
                },
                {
                  text: 'he have',
                  correction: 'he have',
                  explanation: 'unchanged',
                  criterion: 'grammaticalRange' as const,
                  severity: 'critical' as const,
                },
              ],
            },
          ],
        },
      },
    ]
    const { metrics } = computeGradingEvalMetrics({
      allowUnknownCost: false,
      cases,
      rows,
    })
    // 1 out of 2 critical errors have different correction: 50%
    assert.equal(metrics[0]?.rewritePresenceRate, 0.5)
  })

  it('returns 1.0 when all critical/major errors have different corrections', () => {
    const cases = [createCase()]
    const rows = [
      {
        ...createSuccessfulRow(),
        parsedOutput: {
          ...createSuccessfulRow().parsedOutput!,
          errors: [
            {
              category: 'Grammar',
              count: 2,
              examples: [
                {
                  text: 'students is',
                  correction: 'students are',
                  explanation: 'plural',
                  criterion: 'grammaticalRange' as const,
                  severity: 'major' as const,
                },
                {
                  text: 'he have',
                  correction: 'he has',
                  explanation: 'third person',
                  criterion: 'grammaticalRange' as const,
                  severity: 'critical' as const,
                },
              ],
            },
          ],
        },
      },
    ]
    const { metrics } = computeGradingEvalMetrics({
      allowUnknownCost: false,
      cases,
      rows,
    })
    assert.equal(metrics[0]?.rewritePresenceRate, 1.0)
  })

  it('ignores minor and low severity errors', () => {
    const cases = [createCase()]
    const rows = [
      {
        ...createSuccessfulRow(),
        parsedOutput: {
          ...createSuccessfulRow().parsedOutput!,
          errors: [
            {
              category: 'Grammar',
              count: 2,
              examples: [
                {
                  text: 'test',
                  correction: 'test',
                  explanation: 'unchanged',
                  criterion: 'grammaticalRange' as const,
                  severity: 'minor' as const,
                },
                {
                  text: 'test2',
                  correction: 'test2',
                  explanation: 'unchanged',
                  criterion: 'grammaticalRange' as const,
                  severity: 'low' as const,
                },
              ],
            },
          ],
        },
      },
    ]
    const { metrics } = computeGradingEvalMetrics({
      allowUnknownCost: false,
      cases,
      rows,
    })
    // No critical/major errors: should be null or 0 depending on implementation
    assert.ok(metrics[0]?.rewritePresenceRate === null || metrics[0]?.rewritePresenceRate === 0)
  })

  it('returns null when no critical/major errors present', () => {
    const cases = [createCase()]
    const rows = [createSuccessfulRow()]
    const { metrics } = computeGradingEvalMetrics({
      allowUnknownCost: false,
      cases,
      rows,
    })
    // No critical/major errors in default row
    assert.ok(metrics[0]?.rewritePresenceRate === null || metrics[0]?.rewritePresenceRate === 0)
  })
})

describe('crossCriterionDuplicateRate', () => {
  it('detects duplicate spans across criteria', () => {
    const cases = [createCase()]
    const rows = [
      {
        ...createSuccessfulRow(),
        parsedOutput: {
          ...createSuccessfulRow().parsedOutput!,
          errors: [
            {
              category: 'Grammar',
              count: 3,
              examples: [
                {
                  text: 'the students',
                  correction: 'students',
                  explanation: 'removed article',
                  criterion: 'grammaticalRange' as const,
                },
                {
                  text: 'the students',
                  correction: 'those students',
                  explanation: 'demonstrative',
                  criterion: 'lexicalResource' as const,
                },
                {
                  text: 'other error',
                  correction: 'different',
                  explanation: 'unique',
                  criterion: 'coherenceCohesion' as const,
                },
              ],
            },
          ],
        },
      },
    ]
    const { metrics } = computeGradingEvalMetrics({
      allowUnknownCost: false,
      cases,
      rows,
    })
    // 1 duplicate span ('the students') in 2 criteria, plus 1 unique span = 2 distinct spans total, 1 is duplicate: 50%
    assert.equal(metrics[0]?.crossCriterionDuplicateRate, 0.5)
  })

  it('returns 0 when no duplicates across criteria', () => {
    const cases = [createCase()]
    const rows = [
      {
        ...createSuccessfulRow(),
        parsedOutput: {
          ...createSuccessfulRow().parsedOutput!,
          errors: [
            {
              category: 'Grammar',
              count: 2,
              examples: [
                {
                  text: 'text one',
                  correction: 'text one fixed',
                  explanation: 'fix1',
                  criterion: 'grammaticalRange' as const,
                },
                {
                  text: 'text two',
                  correction: 'text two fixed',
                  explanation: 'fix2',
                  criterion: 'lexicalResource' as const,
                },
              ],
            },
          ],
        },
      },
    ]
    const { metrics } = computeGradingEvalMetrics({
      allowUnknownCost: false,
      cases,
      rows,
    })
    assert.equal(metrics[0]?.crossCriterionDuplicateRate, 0)
  })

  it('normalizes spans for comparison', () => {
    const cases = [createCase()]
    const rows = [
      {
        ...createSuccessfulRow(),
        parsedOutput: {
          ...createSuccessfulRow().parsedOutput!,
          errors: [
            {
              category: 'Grammar',
              count: 2,
              examples: [
                {
                  text: '  students  ',
                  correction: 'students fixed',
                  explanation: 'fix1',
                  criterion: 'grammaticalRange' as const,
                },
                {
                  text: 'students',
                  correction: 'different',
                  explanation: 'fix2',
                  criterion: 'lexicalResource' as const,
                },
              ],
            },
          ],
        },
      },
    ]
    const { metrics } = computeGradingEvalMetrics({
      allowUnknownCost: false,
      cases,
      rows,
    })
    // Normalized: both are 'students', so 1 duplicate: 100%
    assert.equal(metrics[0]?.crossCriterionDuplicateRate, 1)
  })
})

describe('severityStabilityScore', () => {
  it('returns 1.0 when all same errorType have consistent severity', () => {
    const cases = [createCase()]
    const rows = [
      {
        ...createSuccessfulRow(),
        parsedOutput: {
          ...createSuccessfulRow().parsedOutput!,
          errors: [
            {
              category: 'SVA',
              count: 2,
              examples: [
                {
                  text: 'text1',
                  correction: 'fixed1',
                  explanation: 'fix1',
                  criterion: 'grammaticalRange' as const,
                  severity: 'critical' as const,
                  errorType: 'SVA',
                },
                {
                  text: 'text2',
                  correction: 'fixed2',
                  explanation: 'fix2',
                  criterion: 'grammaticalRange' as const,
                  severity: 'critical' as const,
                  errorType: 'SVA',
                },
              ],
            },
          ],
        },
      },
    ]
    const { metrics } = computeGradingEvalMetrics({
      allowUnknownCost: false,
      cases,
      rows,
    })
    assert.equal(metrics[0]?.severityStabilityScore, 1.0)
  })

  it('returns <1.0 when errorType has mixed severity assignments', () => {
    const cases = [createCase()]
    const rows = [
      {
        ...createSuccessfulRow(),
        parsedOutput: {
          ...createSuccessfulRow().parsedOutput!,
          errors: [
            {
              category: 'SVA',
              count: 2,
              examples: [
                {
                  text: 'text1',
                  correction: 'fixed1',
                  explanation: 'fix1',
                  criterion: 'grammaticalRange' as const,
                  severity: 'critical' as const,
                  errorType: 'SVA',
                },
                {
                  text: 'text2',
                  correction: 'fixed2',
                  explanation: 'fix2',
                  criterion: 'grammaticalRange' as const,
                  severity: 'major' as const,
                  errorType: 'SVA',
                },
              ],
            },
          ],
        },
      },
    ]
    const { metrics } = computeGradingEvalMetrics({
      allowUnknownCost: false,
      cases,
      rows,
    })
    // SVA appears twice: once critical, once major. No consistency
    assert.ok(metrics[0]?.severityStabilityScore! < 1.0)
  })

  it('excludes errors without severity or errorType from denominator', () => {
    const cases = [createCase()]
    const rows = [
      {
        ...createSuccessfulRow(),
        parsedOutput: {
          ...createSuccessfulRow().parsedOutput!,
          errors: [
            {
              category: 'SVA',
              count: 2,
              examples: [
                {
                  text: 'text1',
                  correction: 'fixed1',
                  explanation: 'fix1',
                  criterion: 'grammaticalRange' as const,
                  severity: 'critical' as const,
                  errorType: 'SVA',
                },
                {
                  text: 'text2',
                  correction: 'fixed2',
                  explanation: 'fix2',
                  criterion: 'grammaticalRange' as const,
                  // No severity or errorType
                },
              ],
            },
          ],
        },
      },
    ]
    const { metrics } = computeGradingEvalMetrics({
      allowUnknownCost: false,
      cases,
      rows,
    })
    // Only the first error counts: perfect consistency
    assert.equal(metrics[0]?.severityStabilityScore, 1.0)
  })
})
