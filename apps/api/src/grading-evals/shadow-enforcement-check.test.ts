import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { GradingEvalCase, GradingEvalOutputRow } from './grading-eval-contracts'
import { computeShadowEnforcementSummary } from './shadow-enforcement-check'

function caseFor(id: string, task: 'task1' | 'task2'): GradingEvalCase {
  return {
    id,
    task,
    type: 'opinion',
    question: 'Question?',
    essay: 'Essay body.',
    target: {
      overallBand: 6,
      taskResponse: 6,
      coherenceCohesion: 6,
      lexicalResource: 6,
      grammaticalRange: 6,
    },
  }
}

interface RowOptions {
  id: string
  repeatIndex?: number
  errors?: GradingEvalOutputRow['parsedOutput'] extends undefined ? never : object[]
  logicAnalysis?: object[]
  sentenceCorrections?: object[]
}

function criteria(band: number) {
  return { band, description: 'x', strengths: [], weaknesses: [], suggestions: [] }
}

function rowFor(options: RowOptions): GradingEvalOutputRow {
  return {
    metadata: {
      caseId: options.id,
      model: 'gpt-4o-mini',
      repeatIndex: options.repeatIndex ?? 0,
      attemptCount: 1,
      latencyMs: 500,
      promptTokens: 100,
      completionTokens: 50,
      totalTokens: 150,
      finishReason: 'stop',
      parseSuccess: true,
      schemaSuccess: true,
    },
    parsedOutput: {
      overallBand: 6,
      taskResponse: criteria(6),
      coherenceCohesion: criteria(6),
      lexicalResource: criteria(6),
      grammaticalRange: criteria(6),
      errors: (options.errors ?? []) as GradingEvalOutputRow['parsedOutput'] extends undefined
        ? never
        : object[],
      ...(options.logicAnalysis ? { logicAnalysis: options.logicAnalysis } : {}),
      ...(options.sentenceCorrections
        ? { sentenceCorrections: options.sentenceCorrections }
        : {}),
    },
    rawOutput: '{}',
  } as GradingEvalOutputRow
}

const logicAnalysis = [
  {
    currentLogic: 'a → b',
    problem: 'p',
    recommendedLogic: 'a → c → b',
    flawType: 'Missing Consequence',
  },
]
const sentenceCorrections = [
  {
    original: 'Essay body.',
    problem: 'TR: x',
    criterion: 'taskResponse',
    rewrite: 'Rewritten essay body sentence.',
  },
]

describe('computeShadowEnforcementSummary', () => {
  it('counts a conforming task 2 row as clean', () => {
    const cases = [caseFor('grading-task2-clean-001', 'task2')]
    const rows = [
      rowFor({
        id: 'grading-task2-clean-001',
        errors: [
          {
            category: 'Task Response',
            count: 1,
            examples: [
              {
                text: 'Essay body.',
                correction: 'Rewritten essay body.',
                explanation: 'Thiếu dẫn chứng.',
                criterion: 'taskResponse',
                errorType: 'UNSUPPORTED_CLAIM',
                severity: 'major',
              },
            ],
          },
        ],
        logicAnalysis,
        sentenceCorrections,
      }),
    ]
    const summary = computeShadowEnforcementSummary(rows, cases)
    assert.equal(summary.task2.rowsChecked, 1)
    assert.equal(summary.task2.rowsRejected, 0)
    assert.equal(summary.task2.rowsDegraded, 0)
    assert.equal(summary.wouldBeRejectionRate, 0)
  })

  it('counts a missing-logicAnalysis task 2 row as a would-be rejection', () => {
    const cases = [caseFor('grading-task2-nologic-001', 'task2')]
    const rows = [
      rowFor({
        id: 'grading-task2-nologic-001',
        errors: [],
        logicAnalysis: [],
        sentenceCorrections,
      }),
    ]
    const summary = computeShadowEnforcementSummary(rows, cases)
    assert.equal(summary.task2.rowsRejected, 1)
    assert.ok(Object.keys(summary.task2.rejectionReasons).some((reason) => reason.includes('logicAnalysis required')))
    assert.equal(summary.wouldBeRejectionRate, 1)
  })

  it('counts a taskResponse error without errorType as rejection plus final-attempt salvage', () => {
    const cases = [caseFor('grading-task2-shape-001', 'task2')]
    const rows = [
      rowFor({
        id: 'grading-task2-shape-001',
        errors: [
          {
            category: 'Task Response',
            count: 1,
            examples: [
              {
                text: 'Essay body.',
                correction: 'Rewritten essay body.',
                explanation: 'Thiếu dẫn chứng.',
                criterion: 'taskResponse',
                severity: 'major',
              },
            ],
          },
        ],
        logicAnalysis,
        sentenceCorrections,
      }),
    ]
    const summary = computeShadowEnforcementSummary(rows, cases)
    // Non-final write path would reject the missing errorType...
    assert.equal(summary.task2.rowsRejected, 1)
    assert.ok(Object.keys(summary.task2.rejectionReasons).some((reason) => reason.includes('errorType required')))
    // ...but the final attempt would strip the example and ship the grade.
    assert.equal(summary.task2.rowsDegraded, 1)
    assert.equal(summary.task2.strippedExampleCount, 1)
    assert.equal(summary.degradationStripRate, 1)
  })

  it('counts a task 1 row missing errorType as a rejection with no degrade path', () => {
    const cases = [caseFor('grading-task1-shape-001', 'task1')]
    const rows = [
      rowFor({
        id: 'grading-task1-shape-001',
        errors: [
          {
            category: 'Grammar',
            count: 1,
            examples: [
              {
                text: 'Essay body.',
                correction: 'Rewritten essay body.',
                explanation: 'Sai ngữ pháp.',
                criterion: 'grammaticalRange',
                severity: 'major',
              },
            ],
          },
        ],
      }),
    ]
    const summary = computeShadowEnforcementSummary(rows, cases)
    assert.equal(summary.task1.rowsChecked, 1)
    assert.equal(summary.task1.rowsRejected, 1)
    assert.equal(summary.task1.rowsDegraded, 0)
  })

  it('skips rows without parsed output (parse/schema failures)', () => {
    const cases = [caseFor('grading-task2-fail-001', 'task2')]
    const failed = {
      ...rowFor({ id: 'grading-task2-fail-001', logicAnalysis, sentenceCorrections }),
      parsedOutput: undefined,
    }
    const summary = computeShadowEnforcementSummary([failed], cases)
    assert.equal(summary.task2.rowsChecked, 0)
    assert.equal(summary.wouldBeRejectionRate, 0)
  })
})
