import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { getReplayableRewriteCache } from './submission-rewrite-cache'

const paragraphs = [
  'Advertising shapes purchasing decisions when consumers pay attention to endorsements.',
  'It can build brand loyalty and improve product awareness.',
  'Emotional appeal influences buying habits and wider social trends.',
  'Thoughtful consumption helps people reassess consumer priorities.',
]
const rewrite = paragraphs.join('\n\n')
const phrases = [
  'purchasing decisions', 'pay attention to', 'build brand loyalty', 'product awareness',
  'emotional appeal', 'buying habits', 'social trends', 'thoughtful consumption',
  'consumer priorities', 'wider social trends',
]

describe('getReplayableRewriteCache paragraph structure', () => {
  it('replays a valid legacy four-paragraph string', () => {
    const cache = getReplayableRewriteCache(grading(rewrite))

    assert.equal(cache?.fullEssayRewrite, rewrite)
    assert.equal(cache?.improvedEssayCollocations.length, 10)
  })

  it('omits structurally invalid cached rewrites', () => {
    assert.equal(getReplayableRewriteCache(grading(paragraphs.join(' '))), null)
    assert.equal(getReplayableRewriteCache(grading(paragraphs.slice(0, 3).join('\n\n'))), null)
  })

  it('omits malformed phonetic cache entries instead of throwing', () => {
    const malformed = grading(rewrite)
    malformed.improvedEssayCollocations = phrases.map((phrase, index) => ({
      phrase,
      phonetic: index === 0 ? null : `/${phrase}/`,
      meaningVi: 'nghia ngan',
    }))

    assert.equal(getReplayableRewriteCache(malformed), null)
  })

  it('omits empty slash-only phonetic cache entries', () => {
    const malformed = grading(rewrite)
    malformed.improvedEssayCollocations = phrases.map((phrase, index) => ({
      phrase,
      phonetic: index === 0 ? '//' : `/${phrase}/`,
      meaningVi: 'nghia ngan',
    }))

    assert.equal(getReplayableRewriteCache(malformed), null)
  })
})

function grading(fullEssayRewrite: string): Record<string, unknown> {
  return {
    fullEssayRewrite,
    improvedEssayCollocations: phrases.map((phrase) => ({
      phrase,
      phonetic: `/${phrase}/`,
      meaningVi: 'nghia ngan',
    })),
    upgradedBands: {
      taskResponse: 7,
      coherenceCohesion: 7,
      lexicalResource: 8,
      grammaticalRange: 7,
    },
    wordCount: 45,
  }
}
