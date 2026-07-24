import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { buildVocabularyPrompt } from './vocabulary-prompt-builder'

describe('buildVocabularyPrompt', () => {
  it('requests the canonical phonetic key and slash-wrapped value', () => {
    const prompt = buildVocabularyPrompt('academic', 'en-vi')

    assert.match(prompt.system, /"phonetic"/)
    assert.match(prompt.system, /phonetic pronunciation/)
    assert.match(prompt.system, /\/fəˈnet\.ɪk\//)
    assert.match(prompt.system, /NEVER use English respelling/)
    assert.match(prompt.system, /kuhm-PEHRZ/)
    assert.match(prompt.system, /Prefer British phonetic pronunciation/)
    assert.doesNotMatch(prompt.system, /\bipa\b/i)
  })
})
