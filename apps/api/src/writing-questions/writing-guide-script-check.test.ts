import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { checkGuideTextForForeignScript } from './writing-guide-script-check.js'

describe('checkGuideTextForForeignScript', () => {
  it('reports no leak for clean Vietnamese text', () => {
    const result = checkGuideTextForForeignScript({
      sections: [{ kind: 'intro', paraphraseHint: 'Tiếng Việt có dấu', thesisHint: 'â ầ ậ' }],
    })
    assert.equal(result.hasLeak, false)
    assert.deepEqual(result.leakPaths, [])
  })

  it('reports leak path for a Hebrew glyph in a nested field', () => {
    const result = checkGuideTextForForeignScript({
      sections: [{ kind: 'intro', paraphraseHint: 'נבדק leaked', thesisHint: 'ok' }],
    })
    assert.equal(result.hasLeak, true)
    assert.ok(result.leakPaths.some((p) => p.includes('paraphraseHint')))
  })

  it('reports leak path for an Arabic glyph inside an array element', () => {
    const result = checkGuideTextForForeignScript({
      sections: [
        {
          kind: 'body',
          collocations: [{ phrase: 'ok', meaning: 'مرحبا' }],
        },
      ],
    })
    assert.equal(result.hasLeak, true)
    assert.ok(result.leakPaths.some((p) => p.includes('collocations') && p.includes('meaning')))
  })

  it('flags bidi format control (RLO) as a leak', () => {
    const result = checkGuideTextForForeignScript({ text: 'normal\u202Etext' })
    assert.equal(result.hasLeak, true)
  })

  it('allows Latin + Common + Inherited (digits, punctuation, Vietnamese diacritics)', () => {
    const result = checkGuideTextForForeignScript({ text: 'Tiếng Việt 123!?,. àáạảã — …' })
    assert.equal(result.hasLeak, false)
  })

  it('walks arrays by index in leak paths', () => {
    const result = checkGuideTextForForeignScript({
      sections: [
        { kind: 'generic', title: 'ok', content: 'ok' },
        { kind: 'generic', title: 'נבדק', content: 'ok' },
      ],
    })
    assert.equal(result.hasLeak, true)
    assert.ok(result.leakPaths.some((p) => p.includes('sections[1]') && p.includes('title')))
  })
})
