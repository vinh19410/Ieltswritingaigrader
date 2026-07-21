import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { describe, it } from 'node:test'
import {
  GradingEvalCaseLoadError,
  loadGradingEvalCases,
} from './load-grading-eval-cases'

describe('loadGradingEvalCases', () => {
  it('loads the synthetic sample fixture', async () => {
    const cases = await loadGradingEvalCases(resolve('src/grading-evals/fixtures/sample-cases.json'))

    assert.equal(cases.length, 4)
    assert.equal(cases[0]?.id, 'task1-band8-opinion-001')
  })

  it('rejects duplicate case ids', async () => {
    const path = join(tmpdir(), `grading-eval-duplicate-${Date.now()}.json`)
    await writeFile(path, JSON.stringify([
      createMinimalCase('duplicate-id'),
      createMinimalCase('duplicate-id'),
    ]), 'utf8')

    await assert.rejects(
      () => loadGradingEvalCases(path),
      GradingEvalCaseLoadError,
    )
  })
})

function createMinimalCase(id: string) {
  return {
    id,
    task: 'task2',
    type: 'opinion',
    question: 'Question?',
    essay: 'This is a short synthetic essay for validation only.',
    target: {
      overallBand: 6,
      taskResponse: 6,
      coherenceCohesion: 6,
      lexicalResource: 6,
      grammaticalRange: 6,
    },
  }
}
