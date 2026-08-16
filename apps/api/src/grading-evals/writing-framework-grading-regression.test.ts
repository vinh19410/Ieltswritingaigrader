import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { GradingEvalCase, GradingEvalOutputRow } from './grading-eval-contracts'
import { compareWritingFrameworkGradingRegression } from './writing-framework-grading-regression'
import { computeGradingEvalMetrics } from './grading-eval-metrics'

function createCase(): GradingEvalCase {
  return {
    id: 'task2-band6-opinion-001',
    task: 'task2',
    type: 'opinion',
    question: 'Question?',
    essay: 'This sentence has a grammar mistake.',
    surface: 'grading',
    expectations: {
      allowAddedExamples: true,
      sourceCompleteness: 'text_only',
      sourceFacts: [],
      injectionCase: false,
    },
    target: {
      overallBand: 6,
      taskResponse: 6,
      coherenceCohesion: 6,
      lexicalResource: 6,
      grammaticalRange: 6,
    },
  }
}

function createRow(taskResponseBand: number, repeatIndex: number): GradingEvalOutputRow {
  return {
    metadata: {
      caseId: 'task2-band6-opinion-001',
      model: 'gpt-4o-mini',
      repeatIndex,
      attemptCount: 1,
      latencyMs: 1000,
      promptTokens: 500,
      completionTokens: 100,
      totalTokens: 600,
      finishReason: 'stop',
      parseSuccess: true,
      schemaSuccess: true,
    },
    parsedOutput: {
      overallBand: taskResponseBand,
      taskResponse: createCriteria(taskResponseBand),
      coherenceCohesion: createCriteria(6),
      lexicalResource: createCriteria(6),
      grammaticalRange: createCriteria(6),
      errors: [],
    },
    rawOutput: '{}',
  }
}

function createCriteria(band: number) {
  return { band, description: 'x', strengths: [], weaknesses: [], suggestions: [] }
}

function metricsFor(rows: GradingEvalOutputRow[]) {
  return computeGradingEvalMetrics({
    allowUnknownCost: true,
    cases: [createCase()],
    rows,
  }).metrics
}

describe('compareWritingFrameworkGradingRegression', () => {
  it('passes when task response MAE stays flat', () => {
    const failures = compareWritingFrameworkGradingRegression({
      baselineRows: [createRow(6, 0)],
      cases: [createCase()],
      candidateRows: [createRow(6, 0)],
    })
    assert.deepEqual(failures, [])
  })

  it('fails with a task response MAE message when the candidate regresses', () => {
    const failures = compareWritingFrameworkGradingRegression({
      baselineRows: [createRow(6, 0), createRow(6, 1)],
      cases: [createCase()],
      candidateRows: [createRow(6, 0), createRow(7, 1)],
    })
    assert.ok(
      failures.some((failure) => failure.includes('task response MAE')),
      `expected a task response MAE failure, got: ${failures.join(' | ')}`,
    )
  })

  it('improving task response MAE does not fail the gate', () => {
    const failures = compareWritingFrameworkGradingRegression({
      baselineRows: [createRow(6, 0), createRow(7, 1)],
      cases: [createCase()],
      candidateRows: [createRow(6, 0), createRow(6, 1)],
    })
    assert.ok(
      !failures.some((failure) => failure.includes('task response MAE')),
      `unexpected task response MAE failure: ${failures.join(' | ')}`,
    )
  })

  it('metrics exposure sanity: taskResponseMae flows into the compared model metrics', () => {
    const metrics = metricsFor([createRow(6, 0), createRow(6, 1)])
    assert.equal(metrics[0]?.taskResponseMae, 0)
    const regressed = metricsFor([createRow(6, 0), createRow(7, 1)])
    assert.ok((regressed[0]?.taskResponseMae ?? 0) > 0)
  })
})
