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
      coherenceCohesion: createCriteria(6.5),
      lexicalResource: createCriteria(6),
      grammaticalRange: createCriteria(6.5),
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
