import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  buildFullTestGradingPdfDocument,
  buildSingleGradingPdfDocument,
  collectTopErrorExamples,
  fullTestOverallBand,
  type PdfExportGradingResult,
} from '../src/grading-pdf-document-builder.ts'
import { PDF_EXPORT_MAX_ERROR_EXAMPLES } from '../src/grading-pdf-document-contracts.ts'

function criteria(band: number) {
  return {
    band,
    description: `Band ${band}`,
    strengths: ['Clear overview', { text: 'Accurate data' }],
    weaknesses: ['Missing comparison'],
    suggestions: ['Add a comparison', { problem: 'Vague', fix: 'Be specific', explanation: 'Reader clarity' }],
  } as PdfExportGradingResult['taskResponse']
}

function gradedResult(overrides: Partial<PdfExportGradingResult> = {}): PdfExportGradingResult {
  return {
    overallBand: 6.5,
    taskResponse: criteria(6),
    coherenceCohesion: criteria(6.5),
    lexicalResource: criteria(7),
    grammaticalRange: criteria(6.5),
    errors: [],
    wordCount: 250,
    ...overrides,
  }
}

describe('single grading pdf document', () => {
  it('builds one section with mapped criteria', () => {
    const doc = buildSingleGradingPdfDocument({
      result: gradedResult(),
      essayContent: 'The chart shows...',
      question: { task: 'task1', type: 'bar chart', title: 'Energy use', prompt: 'Describe the chart.' },
    })

    assert.equal(doc.mode, 'single')
    assert.equal(doc.title, 'IELTS Writing Study Report')
    assert.equal(doc.overallBand, 6.5)
    assert.equal(doc.sections.length, 1)

    const section = doc.sections[0]!
    assert.equal(section.taskKey, 'single')
    assert.equal(section.taskLabel, 'Task 1')
    assert.equal(section.questionTitle, 'Energy use')
    assert.equal(section.criteria.length, 4)
    assert.deepEqual(
      section.criteria.map((item) => item.key),
      ['taskResponse', 'coherenceCohesion', 'lexicalResource', 'grammaticalRange'],
    )
  })

  it('flattens structured strengths and suggestions into plain strings', () => {
    const doc = buildSingleGradingPdfDocument({ result: gradedResult() })
    const first = doc.sections[0]!.criteria[0]!

    assert.deepEqual(first.strengths, ['Clear overview', 'Accurate data'])
    assert.deepEqual(first.suggestions, ['Add a comparison', 'Vague → Be specific (Reader clarity)'])
  })

  it('falls back to a generic task label when the question has no task', () => {
    const doc = buildSingleGradingPdfDocument({ result: gradedResult() })

    assert.equal(doc.sections[0]!.taskLabel, 'Task')
  })

  it('omits an empty essay', () => {
    const doc = buildSingleGradingPdfDocument({ result: gradedResult(), essayContent: '   ' })

    assert.equal(doc.sections[0]!.essay, undefined)
  })
})

describe('word count warnings', () => {
  it('surfaces an under-length warning', () => {
    const doc = buildSingleGradingPdfDocument({
      result: gradedResult({ wordCountWarning: { status: 'under', messageVi: 'Bài viết quá ngắn.' } }),
    })

    assert.equal(doc.sections[0]!.wordCountWarning, 'Bài viết quá ngắn.')
  })

  it('drops an over-length warning, which is not user-facing', () => {
    const doc = buildSingleGradingPdfDocument({
      result: gradedResult({ wordCountWarning: { status: 'over', messageVi: 'Bài viết quá dài.' } }),
    })

    assert.equal(doc.sections[0]!.wordCountWarning, undefined)
  })
})

describe('full test grading pdf document', () => {
  it('weights task 2 double when computing the overall band', () => {
    assert.equal(fullTestOverallBand(6, 7), 6.5)

    const doc = buildFullTestGradingPdfDocument({
      task1Result: gradedResult({ overallBand: 6 }),
      task2Result: gradedResult({ overallBand: 7 }),
    })

    assert.equal(doc.mode, 'full-test')
    assert.equal(doc.title, 'IELTS Full Test Study Report')
    assert.equal(doc.overallBand, 6.5)
    assert.equal(doc.task1Band, 6)
    assert.equal(doc.task2Band, 7)
    assert.equal(doc.sections.length, 2)
  })

  it('marks a no-response task as unavailable and scores it zero', () => {
    const doc = buildFullTestGradingPdfDocument({
      task1Result: gradedResult({ overallBand: 6 }),
      task2Result: { status: 'no_response' },
    })

    const task2 = doc.sections[1]!
    assert.equal(task2.unavailable, true)
    assert.equal(task2.unavailableReason, 'No response')
    assert.equal(task2.criteria.length, 0)
    assert.equal(doc.task2Band, 0)
    assert.equal(doc.overallBand, 2)
  })

  it('marks a missing task differently from a no-response task', () => {
    const doc = buildFullTestGradingPdfDocument({
      task1Result: gradedResult(),
      task2Result: null,
    })

    assert.equal(doc.sections[1]!.unavailableReason, 'Result unavailable')
    assert.equal(doc.overallBand, undefined, 'a missing peer leaves the overall band unknown')
  })
})

describe('collectTopErrorExamples', () => {
  const errorGroup = (category: string, count: number) => ({
    category,
    examples: Array.from({ length: count }, (_, index) => ({
      text: `text ${index}`,
      correction: `correction ${index}`,
      explanation: `explanation ${index}`,
    })),
  })

  it('flattens examples across categories', () => {
    const collected = collectTopErrorExamples([errorGroup('grammar', 2), errorGroup('lexis', 1)] as never)

    assert.equal(collected.length, 3)
    assert.equal(collected[0]!.category, 'grammar')
    assert.equal(collected[2]!.category, 'lexis')
  })

  it('stops at the export cap', () => {
    const collected = collectTopErrorExamples([errorGroup('grammar', 50)] as never)

    assert.equal(collected.length, PDF_EXPORT_MAX_ERROR_EXAMPLES)
  })
})
