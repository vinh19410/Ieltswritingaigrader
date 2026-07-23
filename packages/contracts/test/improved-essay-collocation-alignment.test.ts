import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  improvedEssayCollocationPhraseMatchesRewrite,
  prepareImprovedEssayCollocationsForRewrite,
} from '../src/improved-essay-collocation-alignment.ts'
import type { ImprovedEssayCollocation } from '../src/grading-contracts.ts'

describe('improved essay collocation alignment', () => {
  it('reports phrases that are not copied from the improved essay', () => {
    const rewrite = 'Advertising can shape buying choices when consumers pay attention to endorsements.'
    const prepared = prepareImprovedEssayCollocationsForRewrite(rewrite, [
      collocation('shape purchasing decisions'),
      collocation('pay attention to'),
    ])

    assert.deepEqual(prepared.missingPhrases, ['shape purchasing decisions'])
    assert.equal(improvedEssayCollocationPhraseMatchesRewrite(rewrite, 'pay attention to'), true)
  })

  it('normalizes the required pronunciation for pay attention to', () => {
    const prepared = prepareImprovedEssayCollocationsForRewrite(
      'Consumers pay attention to trusted recommendations.',
      [collocation('pay attention to', 'pay ə-TEN-shən tə it')],
    )

    assert.equal(prepared.collocations[0]?.phonetic, '/peɪ əˈtɛn.ʃən tuː/')
    assert.equal(prepared.changed, true)
  })
})

function collocation(phrase: string, phonetic = '/test/'): ImprovedEssayCollocation {
  return {
    phrase,
    phonetic,
    meaningVi: 'nghia',
  }
}
