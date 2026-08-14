import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { parseGeneratedWritingGuide } from './writing-guide-model-output.js'

const VALID_TASK2 = JSON.stringify({
  sections: [
    { kind: 'intro', paraphraseHint: 'Nhiều người tin...', thesisHint: 'Cần nỗ lực hơn.' },
    {
      kind: 'body',
      title: 'Body 1',
      topicSentence: 'Cần chăm chỉ.',
      ideas: [{ idea: 'Luyện tập', explain: 'Mỗi ngày', example: 'VĐV', effect: 'Giỏi lên' }],
      collocations: [{ phrase: 'as a result', meaning: 'kết quả là' }],
    },
    {
      kind: 'body',
      title: 'Body 2',
      topicSentence: 'Tài năng thôi chưa đủ.',
      ideas: [{ idea: 'Thiếu rèn', explain: 'Mất kỹ năng', example: 'Thần đồng', effect: 'Lu mờ' }],
    },
    { kind: 'conclusion', summary: 'Tóm lại.', restate: 'Nỗ lực quyết định.' },
    { kind: 'paraphrasing', chains: [['People talk loudly', "It's distracting"]] },
  ],
})

describe('parseGeneratedWritingGuide', () => {
  it('parses a valid Task 2 guide', () => {
    const result = parseGeneratedWritingGuide('task2', VALID_TASK2)
    assert.equal(result.ok, true)
    if (result.ok) assert.equal(result.sections.length, 5)
  })

  it('strips embedded collocations from parsed body sections', () => {
    // VALID_TASK2's first body carries one embedded collocation; the parser
    // must drop it so newly generated docs never persist embedded chips.
    const result = parseGeneratedWritingGuide('task2', VALID_TASK2)
    assert.equal(result.ok, true)
    if (result.ok) {
      const body = result.sections.find((s) => s.kind === 'body')
      if (!body || body.kind !== 'body') assert.fail('expected a body section')
      assert.deepEqual(body.collocations, [])
    }
  })

  it('parses a valid Task 1 generic guide', () => {
    const result = parseGeneratedWritingGuide('task1', JSON.stringify({
      sections: [{ kind: 'generic', title: 'Phân tích', content: 'c' }],
    }))
    assert.equal(result.ok, true)
  })

  it('rejects invalid JSON with invalid_json', () => {
    const result = parseGeneratedWritingGuide('task2', 'not json')
    assert.deepEqual(result, { ok: false, issues: ['invalid_json'] })
  })

  it('rejects missing sections array', () => {
    const result = parseGeneratedWritingGuide('task2', JSON.stringify({ foo: 1 }))
    assert.deepEqual(result, { ok: false, issues: ['missing_sections'] })
  })

  it('rejects empty sections array', () => {
    const result = parseGeneratedWritingGuide('task2', JSON.stringify({ sections: [] }))
    assert.deepEqual(result, { ok: false, issues: ['missing_sections'] })
  })

  it('rejects Hebrew glyph with non_vi_script', () => {
    const withHebrew = JSON.stringify({
      sections: [
        { kind: 'intro', paraphraseHint: 'נבדק vietnamese text', thesisHint: 'ok' },
        { kind: 'body', title: 'Body 1', topicSentence: 'ts', ideas: [{ idea: 'i', explain: 'e', example: 'ex', effect: 'ef' }] },
        { kind: 'body', title: 'Body 2', topicSentence: 'ts', ideas: [{ idea: 'i', explain: 'e', example: 'ex', effect: 'ef' }] },
        { kind: 'conclusion', summary: 's', restate: 'r' },
        { kind: 'paraphrasing', chains: [['a', 'b']] },
      ],
    })
    const result = parseGeneratedWritingGuide('task2', withHebrew)
    assert.equal(result.ok, false)
    if (!result.ok) assert.ok(result.issues.includes('non_vi_script'))
  })

  it('rejects Arabic glyph in body meaning', () => {
    const withArabic = JSON.stringify({
      sections: [
        { kind: 'intro', paraphraseHint: 'p', thesisHint: 't' },
        { kind: 'body', title: 'Body 1', topicSentence: 'ts', ideas: [{ idea: 'i', explain: 'e', example: 'ex', effect: 'ef' }], collocations: [{ phrase: 'ok', meaning: 'مرحبا' }] },
        { kind: 'body', title: 'Body 2', topicSentence: 'ts', ideas: [{ idea: 'i', explain: 'e', example: 'ex', effect: 'ef' }] },
        { kind: 'conclusion', summary: 's', restate: 'r' },
        { kind: 'paraphrasing', chains: [['a', 'b']] },
      ],
    })
    const result = parseGeneratedWritingGuide('task2', withArabic)
    assert.equal(result.ok, false)
    if (!result.ok) assert.ok(result.issues.includes('non_vi_script'))
  })

  it('rejects bidi format control (RLO) character', () => {
    const withRlo = JSON.stringify({
      sections: [
        { kind: 'intro', paraphraseHint: 'normal text\u202E', thesisHint: 't' },
        { kind: 'body', title: 'Body 1', topicSentence: 'ts', ideas: [{ idea: 'i', explain: 'e', example: 'ex', effect: 'ef' }] },
        { kind: 'body', title: 'Body 2', topicSentence: 'ts', ideas: [{ idea: 'i', explain: 'e', example: 'ex', effect: 'ef' }] },
        { kind: 'conclusion', summary: 's', restate: 'r' },
        { kind: 'paraphrasing', chains: [['a', 'b']] },
      ],
    })
    const result = parseGeneratedWritingGuide('task2', withRlo)
    assert.equal(result.ok, false)
    if (!result.ok) assert.ok(result.issues.includes('non_vi_script'))
  })

  it('rejects Task 2 missing a body (parity)', () => {
    const oneBody = JSON.stringify({
      sections: [
        { kind: 'intro', paraphraseHint: 'p', thesisHint: 't' },
        { kind: 'body', title: 'Body 1', topicSentence: 'ts', ideas: [{ idea: 'i', explain: 'e', example: 'ex', effect: 'ef' }] },
        { kind: 'conclusion', summary: 's', restate: 'r' },
        { kind: 'paraphrasing', chains: [['a', 'b']] },
      ],
    })
    const result = parseGeneratedWritingGuide('task2', oneBody)
    assert.equal(result.ok, false)
    if (!result.ok) assert.deepEqual(result.issues, ['missing_sections'])
  })

  it('rejects Task 2 missing paraphrasing', () => {
    const noPara = JSON.stringify({
      sections: [
        { kind: 'intro', paraphraseHint: 'p', thesisHint: 't' },
        { kind: 'body', title: 'Body 1', topicSentence: 'ts', ideas: [{ idea: 'i', explain: 'e', example: 'ex', effect: 'ef' }] },
        { kind: 'body', title: 'Body 2', topicSentence: 'ts', ideas: [{ idea: 'i', explain: 'e', example: 'ex', effect: 'ef' }] },
        { kind: 'conclusion', summary: 's', restate: 'r' },
      ],
    })
    const result = parseGeneratedWritingGuide('task2', noPara)
    assert.equal(result.ok, false)
    if (!result.ok) assert.deepEqual(result.issues, ['missing_sections'])
  })

  it('rejects Task 2 with an extra generic section', () => {
    const extraGeneric = JSON.parse(VALID_TASK2)
    extraGeneric.sections.push({ kind: 'generic', title: 'extra', content: 'x' })
    const result = parseGeneratedWritingGuide('task2', JSON.stringify(extraGeneric))
    assert.equal(result.ok, false)
    if (!result.ok) assert.deepEqual(result.issues, ['missing_sections'])
  })

  it('rejects body with more than 2 ideas', () => {
    const threeIdeas = JSON.parse(VALID_TASK2)
    threeIdeas.sections[1].ideas.push(
      { idea: 'a', explain: 'b', example: 'c', effect: 'd' },
      { idea: 'a', explain: 'b', example: 'c', effect: 'd' },
    )
    const result = parseGeneratedWritingGuide('task2', JSON.stringify(threeIdeas))
    assert.equal(result.ok, false)
  })

  it('Vietnamese diacritics are NOT rejected as foreign', () => {
    const withDiacritics = JSON.stringify({
      sections: [
        { kind: 'intro', paraphraseHint: 'Tiếng Việt có dấu: à á ạ ả ã', thesisHint: 'â ầ ậ ẩ ẫ' },
        { kind: 'body', title: 'Body 1', topicSentence: 'đ é ẹ ẻ ã', ideas: [{ idea: 'ô ồ ộ', explain: 'ơ ờ ợ', example: 'ư ừ ự', effect: 'ỉ ị' }] },
        { kind: 'body', title: 'Body 2', topicSentence: 'ts', ideas: [{ idea: 'i', explain: 'e', example: 'ex', effect: 'ef' }] },
        { kind: 'conclusion', summary: 's', restate: 'r' },
        { kind: 'paraphrasing', chains: [['a', 'b']] },
      ],
    })
    const result = parseGeneratedWritingGuide('task2', withDiacritics)
    assert.equal(result.ok, true)
  })
})
