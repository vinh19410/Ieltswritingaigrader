import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import type { GradingEvalCase } from './grading-eval-contracts'
import { TAXONOMY_VOCABULARY } from './grading-eval-detection-metrics'

function loadJson(name: string): GradingEvalCase[] {
  return JSON.parse(
    readFileSync(`src/grading-evals/fixtures/${name}`, 'utf8'),
  ) as GradingEvalCase[]
}

/**
 * The baseline run-input file and the mirror carry the same grading cases in
 * two shapes: run-input (no expectations — the runner must not demand judge
 * flags) and gate shape (expectations + provenance triple). The couple is held
 * together by the six core fields the case-set hash covers, NOT by
 * byte-identity — the mirror legitimately adds wrapper fields.
 */
describe('writing framework fixture files', () => {
  const baseline = loadJson('writing-framework-grading-baseline-cases.json')
  const mirror = loadJson('writing-framework-cases.json')
  const mirrorGrading = mirror.filter(
    (evalCase) => evalCase.surface === undefined || evalCase.surface === 'grading',
  )
  const mirrorById = new Map(mirrorGrading.map((evalCase) => [evalCase.id, evalCase]))

  it('baseline run-input file carries no expectations or provenance triple', () => {
    for (const evalCase of baseline) {
      assert.equal(evalCase.expectations, undefined, `${evalCase.id} must stay run-input shape`)
      assert.equal(evalCase.provenance, undefined, `${evalCase.id} must not carry provenance`)
    }
  })

  it('mirror grading subset carries expectations plus the provenance triple on every case', () => {
    for (const evalCase of mirrorGrading) {
      assert.ok(evalCase.expectations, `${evalCase.id} missing expectations (gate would drop it)`)
      assert.equal(evalCase.provenance, 'synthetic', `${evalCase.id} provenance`)
      assert.equal(evalCase.piiReviewed, true, `${evalCase.id} piiReviewed`)
      assert.ok(evalCase.sourceLicense, `${evalCase.id} sourceLicense`)
    }
  })

  it('exposes 17 gate-eligible grading cases in the mirror (5 legacy + 12 planted-flaw)', () => {
    assert.equal(baseline.length, 17)
    assert.equal(
      mirrorGrading.filter((evalCase) => evalCase.expectations !== undefined).length,
      17,
    )
  })

  it('keeps the six hashed core fields identical between baseline and mirror', () => {
    for (const baselineCase of baseline) {
      const mirrored = mirrorById.get(baselineCase.id)
      assert.ok(mirrored, `${baselineCase.id} missing from mirror (caseSetHash would mismatch)`)
      assert.equal(mirrored?.task, baselineCase.task, `${baselineCase.id} task drift`)
      assert.equal(mirrored?.type, baselineCase.type, `${baselineCase.id} type drift`)
      assert.equal(mirrored?.question, baselineCase.question, `${baselineCase.id} question drift`)
      assert.equal(mirrored?.essay, baselineCase.essay, `${baselineCase.id} essay drift`)
      assert.deepEqual(mirrored?.target, baselineCase.target, `${baselineCase.id} target drift`)
    }
  })

  it('planted-flaw cases tag only taxonomy-vocabulary codes', () => {
    const taxonomyVocabulary = TAXONOMY_VOCABULARY
    for (const evalCase of baseline) {
      for (const tag of evalCase.expectedIssueTags ?? []) {
        assert.ok(
          taxonomyVocabulary.has(tag),
          `${evalCase.id} carries non-taxonomy tag "${tag}" — it would be excluded from the detection metric`,
        )
      }
    }
  })

  it('planted-flaw corpus spans band 5-8 with three FP guards and one under-cap guard', () => {
    const tagged = baseline.filter(
      (evalCase) => (evalCase.expectedIssueTags ?? []).length > 0,
    )
    const guards = baseline.filter(
      (evalCase) => (evalCase.expectedIssueTags ?? []).length === 0,
    )
    // 12 planted-flaw cases: 10 carry tags (the over-generalisation case is
    // both tagged and the under-cap guard via its gold TR 7), 2 are pure FP
    // guards; the 5 legacy cases carry no tags (implicit guards).
    assert.equal(tagged.length, 10)
    assert.equal(guards.length, 7)
    assert.ok(guards.some((guard) => guard.id === 'grading-task1-strong-overview-001'))
    assert.ok(guards.some((guard) => guard.id === 'grading-task2-strong-7-001'))
    // The under-cap guard carries its single expected tag, so it sits in the
    // tagged group while still guarding against capping below gold TR 7.
    assert.ok(tagged.some((entry) => entry.id === 'grading-task2-overgeneralization-001'))
    for (const evalCase of baseline) {
      const band = evalCase.target.taskResponse
      assert.ok(band >= 5 && band <= 8, `${evalCase.id} gold TR/TA ${band} outside corpus span 5-8`)
    }
  })
})
