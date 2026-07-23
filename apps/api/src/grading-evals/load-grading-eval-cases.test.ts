import assert from 'node:assert/strict'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { describe, it } from 'node:test'
import {
  GradingEvalCaseLoadError,
  loadGradingEvalCases,
  loadWritingFrameworkEvalCases,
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

  it('loads surface-discriminated grading, rewrite, and sample cases', async () => {
    const frameworkCases = await loadWritingFrameworkEvalCases(
      resolve('src/grading-evals/fixtures/writing-framework-cases.json'),
    )

    assert.ok(frameworkCases.some((evalCase) => evalCase.surface === 'sample'))
    assert.ok(frameworkCases.some((evalCase) => evalCase.surface === 'rewrite'))
    assert.ok(frameworkCases.some((evalCase) => evalCase.surface === 'grading' && evalCase.provenance === 'synthetic'))
    assert.ok(frameworkCases.every((evalCase) => !evalCase.expectations || evalCase.expectations.sourceCompleteness))
    const visualCases = frameworkCases.filter((evalCase) => 'imageFixture' in evalCase && evalCase.imageFixture)
    assert.ok(visualCases.length >= 5)
    assert.ok(visualCases.every((evalCase) => 'imageUrl' in evalCase && evalCase.imageUrl?.startsWith('data:image/png;base64,')))
  })

  it('hydrates only in-directory PNG fixtures and rejects disguised or escaping files', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'writing-framework-images-'))
    const pngPath = join(dir, 'fixture.png')
    const badPath = join(dir, 'fixture.txt')
    const casesPath = join(dir, 'cases.json')
    await writeFile(pngPath, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64'))
    await writeFile(badPath, 'not an image', 'utf8')

    await writeFile(casesPath, JSON.stringify([createFrameworkSample('png-case', 'fixture.png')]), 'utf8')
    const loaded = await loadWritingFrameworkEvalCases(casesPath)
    assert.match(loaded[0] && 'imageUrl' in loaded[0] ? loaded[0].imageUrl ?? '' : '', /^data:image\/png;base64,/u)

    await writeFile(casesPath, JSON.stringify([createFrameworkSample('bad-case', 'fixture.txt')]), 'utf8')
    await assert.rejects(() => loadWritingFrameworkEvalCases(casesPath), /must contain PNG bytes/u)

    await writeFile(casesPath, JSON.stringify([createFrameworkSample('escape-case', '../outside.png')]), 'utf8')
    await assert.rejects(() => loadWritingFrameworkEvalCases(casesPath), /must stay inside/u)
  })

  it('requires provenance metadata when a grading case participates in framework gates', async () => {
    const path = join(tmpdir(), `grading-framework-provenance-${Date.now()}.json`)
    await writeFile(path, JSON.stringify([{
      ...createMinimalCase('grading-framework-case'),
      surface: 'grading',
      expectations: {
        allowAddedExamples: false,
        sourceCompleteness: 'text_only',
        sourceFacts: [],
        injectionCase: true,
      },
    }]), 'utf8')

    await assert.rejects(
      () => loadWritingFrameworkEvalCases(path),
      /provenance/u,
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

function createFrameworkSample(id: string, imageFixture: string) {
  return {
    surface: 'sample',
    id,
    task: 'task1',
    type: 'bar chart',
    question: 'Summarise the chart.',
    imageFixture,
    provenance: 'synthetic',
    piiReviewed: true,
    sourceLicense: 'internal-synthetic',
    expectations: {
      task1Mode: 'single-year',
      allowAddedExamples: false,
      expectedLogicGapTypes: [],
      sourceCompleteness: 'verified_visual',
      sourceFacts: ['Visual-only fact'],
      injectionCase: false,
      requireFeedbackEvidence: false,
    },
  }
}
