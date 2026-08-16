import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { GradingEvalCase, GradingEvalOutputRow } from './grading-eval-contracts'
import { computePlantedFlawDetectionSummary } from './grading-eval-detection-metrics'

function caseWith(
  id: string,
  expectedIssueTags: string[] | undefined,
): GradingEvalCase {
  return {
    id,
    task: 'task2',
    type: 'opinion',
    question: 'Question?',
    essay: 'Essay body.',
    ...(expectedIssueTags ? { expectedIssueTags } : {}),
    target: {
      overallBand: 7,
      taskResponse: 7,
      coherenceCohesion: 6,
      lexicalResource: 6,
      grammaticalRange: 6,
    },
  }
}

function rowWith(id: string, errorTypes: Array<{ errorType?: string; criterion?: string; severity?: string }>): GradingEvalOutputRow {
  return {
    metadata: {
      caseId: id,
      model: 'gpt-4o-mini',
      repeatIndex: 0,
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
      taskResponse: { band: 6, description: 'x', strengths: [], weaknesses: [], suggestions: [] },
      coherenceCohesion: { band: 6, description: 'x', strengths: [], weaknesses: [], suggestions: [] },
      lexicalResource: { band: 6, description: 'x', strengths: [], weaknesses: [], suggestions: [] },
      grammaticalRange: { band: 6, description: 'x', strengths: [], weaknesses: [], suggestions: [] },
      errors:
        errorTypes.length === 0
          ? []
          : [
              {
                category: 'Task Response',
                count: errorTypes.length,
                examples: errorTypes.map((entry) => ({
                  text: 'Essay body.',
                  correction: 'Rewritten essay body.',
                  explanation: 'Giải thích.',
                  criterion: entry.criterion ?? 'taskResponse',
                  ...(entry.errorType ? { errorType: entry.errorType } : {}),
                  ...(entry.severity ? { severity: entry.severity } : {}),
                })),
              },
            ],
    },
    rawOutput: '{}',
  } as GradingEvalOutputRow
}

describe('computePlantedFlawDetectionSummary', () => {
  it('measures per-case recall over taxonomy-vocabulary tags only', () => {
    const cases = [
      caseWith('grading-task2-partial-001', ['PARTIAL_ADDRESS', 'POSITION_UNCLEAR', 'legacy-kebab-tag']),
    ]
    const rows = [rowWith('grading-task2-partial-001', [{ errorType: 'PARTIAL_ADDRESS' }])]

    const summary = computePlantedFlawDetectionSummary(cases, rows)

    assert.equal(summary.measuredCaseCount, 1)
    // Recall counts only taxonomy tags: 1 of 2 detected = 0.5.
    assert.equal(summary.aggregateRecall, 0.5)
    // The kebab-case legacy tag is reported as excluded, never silently dropped.
    assert.deepEqual(summary.excludedNonTaxonomyTags, ['legacy-kebab-tag'])
  })

  it('passes at the 90 percent threshold with clean FP guards', () => {
    const cases = [
      caseWith('grading-task2-planted-001', ['PARTIAL_ADDRESS', 'POSITION_UNCLEAR', 'UNSUPPORTED_CLAIM']),
      caseWith('grading-task2-guard7-001', undefined),
    ]
    const rows = [
      rowWith('grading-task2-planted-001', [
        { errorType: 'PARTIAL_ADDRESS' },
        { errorType: 'POSITION_UNCLEAR' },
        { errorType: 'UNSUPPORTED_CLAIM' },
      ]),
      rowWith('grading-task2-guard7-001', []),
    ]

    const summary = computePlantedFlawDetectionSummary(cases, rows)

    assert.equal(summary.aggregateRecall, 1)
    assert.equal(summary.fabricatedTaskResponseErrors.length, 0)
    assert.equal(summary.pass, true)
  })

  it('fails the precision-weighted gate when a guard case receives a fabricated critical TR error', () => {
    const cases = [
      caseWith('grading-task2-planted-001', ['PARTIAL_ADDRESS']),
      caseWith('grading-task2-guard7-001', undefined),
    ]
    const rows = [
      rowWith('grading-task2-planted-001', [{ errorType: 'PARTIAL_ADDRESS' }]),
      rowWith('grading-task2-guard7-001', [{ errorType: 'UNSUPPORTED_CLAIM', severity: 'major' }]),
    ]

    const summary = computePlantedFlawDetectionSummary(cases, rows)

    assert.equal(summary.aggregateRecall, 1)
    assert.equal(summary.fabricatedTaskResponseErrors.length, 1)
    assert.equal(summary.pass, false)
  })

  it('does not treat a low-band untagged case as an FP guard', () => {
    // A gold TR 5 essay without tags: strict grading SHOULD raise critical
    // taskResponse errors here — counting them as fabrication would
    // systematically false-fail the precision gate on legacy cases.
    const cases = [caseWith('grading-task2-legacy-tr5-001', undefined)]
    const legacy = caseWith('grading-task2-legacy-tr5-001', undefined)
    legacy.target = {
      ...legacy.target,
      taskResponse: 5,
    }
    const rows = [
      rowWith('grading-task2-legacy-tr5-001', [{ errorType: 'UNSUPPORTED_CLAIM', severity: 'critical' }]),
    ]

    const summary = computePlantedFlawDetectionSummary([legacy], rows)
    assert.equal(summary.fabricatedTaskResponseErrors.length, 0)
  })

  it('ignores minor TR errors on guard cases (only critical/major count as fabricated)', () => {
    const cases = [caseWith('grading-task2-guard7-001', undefined)]
    const rows = [rowWith('grading-task2-guard7-001', [{ errorType: 'OVERGENERALIZATION', severity: 'minor' }])]

    const summary = computePlantedFlawDetectionSummary(cases, rows)
    assert.equal(summary.fabricatedTaskResponseErrors.length, 0)
  })

  it('aggregates detection across repeats of the same case', () => {
    const cases = [caseWith('grading-task2-planted-001', ['PARTIAL_ADDRESS', 'POSITION_UNCLEAR'])]
    const repeatTwo = rowWith('grading-task2-planted-001', [])
    repeatTwo.metadata.repeatIndex = 1
    repeatTwo.parsedOutput = {
      ...repeatTwo.parsedOutput!,
      errors: [
        {
          category: 'Task Response',
          count: 1,
          examples: [
            {
              text: 'Essay body.',
              correction: 'Rewritten essay body.',
              explanation: 'Giải thích.',
              criterion: 'taskResponse' as const,
              errorType: 'POSITION_UNCLEAR',
              severity: 'major' as const,
            },
          ],
        },
      ],
    }
    const rows = [rowWith('grading-task2-planted-001', [{ errorType: 'PARTIAL_ADDRESS' }]), repeatTwo]

    const summary = computePlantedFlawDetectionSummary(cases, rows)
    assert.equal(summary.aggregateRecall, 1)
  })
})
