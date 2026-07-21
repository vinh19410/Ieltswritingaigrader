import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  fullTestGradingRequestSchema,
  fullTestGradingSubmitResponseSchema,
  fullTestTaskResultSchema,
  noResponseGradingResultSchema,
  type FullTestTaskResult,
  type GradingResponse,
  type NoResponseGradingResult,
} from '../src/grading-contracts.js'

const task1Essay = {
  content: '',
  question: 'Describe the chart.',
  task: 'task1' as const,
  type: 'bar chart' as const,
  questionId: 'question-1',
}

const task2Essay = {
  content: 'Task 2 essay.',
  question: 'Discuss both views.',
  task: 'task2' as const,
  type: 'discussion' as const,
  questionId: 'question-2',
}

function noResponseResult(essay: typeof task1Essay | typeof task2Essay): NoResponseGradingResult {
  const criterion = () => ({
    band: 0 as const,
    description: 'Không có bài làm.',
    strengths: [],
    weaknesses: [],
    suggestions: [],
  })

  return {
    status: 'no_response',
    overallBand: 0,
    taskResponse: criterion(),
    coherenceCohesion: criterion(),
    lexicalResource: criterion(),
    grammaticalRange: criterion(),
    essay,
    errors: [],
    wordCount: 0,
  }
}

describe('full test grading contracts', () => {
  it('accepts empty essay content in full test requests', () => {
    const result = fullTestGradingRequestSchema.safeParse({
      essays: { task1: task1Essay, task2: { ...task2Essay, content: '   ' } },
    })

    assert.equal(result.success, true, result.success ? '' : result.error.message)
  })

  it('exports a no-response task result with the original essay', () => {
    const noResponse = noResponseResult(task1Essay)
    const taskResult: FullTestTaskResult = noResponse

    assert.equal(noResponseGradingResultSchema.safeParse(noResponse).success, true)
    assert.equal(fullTestTaskResultSchema.safeParse(taskResult).success, true)
  })

  it('keeps no-response results structurally safe for legacy web result consumers', () => {
    const noResponse = noResponseResult(task1Essay)
    const legacyResult: GradingResponse = noResponse

    assert.equal(legacyResult.overallBand, 0)
    assert.equal(legacyResult.taskResponse.band, 0)
    assert.deepEqual(legacyResult.errors, [])
  })

  it('accepts completed full test responses containing no-response results', () => {
    const result = fullTestGradingSubmitResponseSchema.safeParse({
      status: 'completed',
      task1Result: noResponseResult(task1Essay),
      task2Result: noResponseResult({ ...task2Essay, content: '' }),
    })

    assert.equal(result.success, true, result.success ? '' : result.error.message)
  })

  it('accepts partial responses whose Task 1 result is no-response', () => {
    const result = fullTestGradingSubmitResponseSchema.safeParse({
      status: 'partial',
      task1Result: noResponseResult(task1Essay),
      task2Error: 'Task 2 grading failed.',
    })

    assert.equal(result.success, true, result.success ? '' : result.error.message)
  })
})
