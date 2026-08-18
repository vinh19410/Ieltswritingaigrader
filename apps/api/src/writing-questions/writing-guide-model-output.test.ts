import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { isCachedWritingGuideCurrent, parseGeneratedWritingGuide, validateGeneratedWritingGuide } from './writing-guide-model-output.js'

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

const VALID_TASK1_NEW = JSON.stringify({
  sections: [
    { kind: 't1-introduction', paraphraseHint: 'Paraphrase đề bằng một câu duy nhất.' },
    { kind: 't1-overview', visualType: 'changes-over-time', overviewHint: 'Hai xu hướng nổi bật nhất.' },
    { kind: 't1-body', title: 'Body 1', dataGrouping: 'Nhóm các danh mục tăng.', comparisonFocus: 'So sánh mức tăng.' },
    { kind: 't1-body', title: 'Body 2', dataGrouping: 'Nhóm các danh mục giảm.', comparisonFocus: 'So sánh mức giảm.' },
  ],
})

const ENGLISH_TASK1 = JSON.stringify({
  sections: [
    { kind: 't1-introduction', paraphraseHint: 'Paraphrase the chart showing Australian new car sales in one sentence.' },
    { kind: 't1-overview', visualType: 'no-change', overviewHint: 'Write a qualitative overview of the main shares without quoting figures.' },
    { kind: 't1-body', title: 'Body 1', dataGrouping: 'Group the largest categories together in this paragraph.', comparisonFocus: 'Compare the highest share against the next largest brand.' },
    { kind: 't1-body', title: 'Body 2', dataGrouping: 'Group the remaining smaller brands in the second paragraph.', comparisonFocus: 'Compare the lowest shares and any similar proportions.' },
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

  it('parses a valid Task 1 teacher scaffold', () => {
    const result = parseGeneratedWritingGuide('task1', VALID_TASK1_NEW)
    assert.equal(result.ok, true)
    if (result.ok) assert.equal(result.sections.length, 4)
  })

  it('rejects a Task 1 generic guide (scaffold is now required)', () => {
    const result = parseGeneratedWritingGuide('task1', JSON.stringify({
      sections: [{ kind: 'generic', title: 'Phân tích', content: 'c' }],
    }))
    assert.equal(result.ok, false)
    if (!result.ok) assert.deepEqual(result.issues, ['missing_sections'])
  })

  it('rejects Task 1 scaffold with sections out of order', () => {
    const swapped = JSON.parse(VALID_TASK1_NEW)
    const sections = swapped.sections
    ;[sections[0], sections[1]] = [sections[1], sections[0]]
    const result = parseGeneratedWritingGuide('task1', JSON.stringify(swapped))
    assert.equal(result.ok, false)
    if (!result.ok) assert.deepEqual(result.issues, ['missing_sections'])
  })

  it('rejects Task 1 scaffold with swapped body titles', () => {
    const swapped = JSON.parse(VALID_TASK1_NEW)
    swapped.sections[2].title = 'Body 2'
    swapped.sections[3].title = 'Body 1'
    const result = parseGeneratedWritingGuide('task1', JSON.stringify(swapped))
    assert.equal(result.ok, false)
    if (!result.ok) assert.deepEqual(result.issues, ['missing_sections'])
  })

  it('accepts Task 1 body titles after whitespace/case normalization', () => {
    const casual = JSON.parse(VALID_TASK1_NEW)
    casual.sections[2].title = ' body 1 '
    casual.sections[3].title = 'BODY 2'
    const result = parseGeneratedWritingGuide('task1', JSON.stringify(casual))
    assert.equal(result.ok, true)
  })

  it('rejects Task 1 scaffold with a missing section', () => {
    const partial = JSON.parse(VALID_TASK1_NEW)
    partial.sections.pop()
    const result = parseGeneratedWritingGuide('task1', JSON.stringify(partial))
    assert.equal(result.ok, false)
    if (!result.ok) assert.deepEqual(result.issues, ['missing_sections'])
  })

  it('rejects Task 1 scaffold with an invalid visualType', () => {
    const invalid = JSON.parse(VALID_TASK1_NEW)
    invalid.sections[1].visualType = 'static'
    const result = parseGeneratedWritingGuide('task1', JSON.stringify(invalid))
    assert.equal(result.ok, false)
    if (!result.ok) assert.deepEqual(result.issues, ['structure'])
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

  it('rejects Task 2 missing the conclusion (pre-framework 3-part cache shape)', () => {
    const noConclusion = JSON.stringify({
      sections: [
        { kind: 'intro', paraphraseHint: 'p', thesisHint: 't' },
        { kind: 'body', title: 'Body 1', topicSentence: 'ts', ideas: [{ idea: 'i', explain: 'e', example: 'ex', effect: 'ef' }] },
        { kind: 'body', title: 'Body 2', topicSentence: 'ts', ideas: [{ idea: 'i', explain: 'e', example: 'ex', effect: 'ef' }] },
        { kind: 'paraphrasing', chains: [['a', 'b']] },
      ],
    })
    const result = parseGeneratedWritingGuide('task2', noConclusion)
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

describe('isCachedWritingGuideCurrent', () => {
  it('accepts a Task 2 cache carrying the full framework', () => {
    assert.equal(isCachedWritingGuideCurrent('task2', JSON.parse(VALID_TASK2).sections), true)
  })

  it('rejects a Task 2 cache missing the conclusion', () => {
    const threePart = JSON.parse(VALID_TASK2).sections.filter(
      (section: { kind: string }) => section.kind !== 'conclusion',
    )
    assert.equal(isCachedWritingGuideCurrent('task2', threePart), false)
  })

  it('rejects a task outside the enum (casing or junk), never throws', () => {
    assert.equal(isCachedWritingGuideCurrent('Task 2', JSON.parse(VALID_TASK2).sections), false)
  })

  it('rejects sections JSON.stringify cannot serialize, never throws', () => {
    assert.equal(isCachedWritingGuideCurrent('task2', { sections: 1n }), false)
  })

  it('still treats a structurally valid English Task 1 cache as current', () => {
    assert.equal(isCachedWritingGuideCurrent('task1', JSON.parse(ENGLISH_TASK1).sections), true)
  })
})

describe('validateGeneratedWritingGuide', () => {
  it('parses English Task 1 but rejects it as not_vietnamese', () => {
    const parsed = parseGeneratedWritingGuide('task1', ENGLISH_TASK1)
    assert.equal(parsed.ok, true)
    const validated = validateGeneratedWritingGuide('task1', ENGLISH_TASK1)
    assert.equal(validated.ok, false)
    if (!validated.ok) assert.deepEqual(validated.issues, ['not_vietnamese'])
  })

  it('keeps Hebrew as non_vi_script, not not_vietnamese', () => {
    const withHebrew = JSON.parse(VALID_TASK2)
    withHebrew.sections[0].paraphraseHint = 'Hebrew leak שלום'
    const text = JSON.stringify(withHebrew)
    const parsed = parseGeneratedWritingGuide('task2', text)
    assert.equal(parsed.ok, false)
    if (!parsed.ok) assert.deepEqual(parsed.issues, ['non_vi_script'])
    const validated = validateGeneratedWritingGuide('task2', text)
    assert.equal(validated.ok, false)
    if (!validated.ok) assert.deepEqual(validated.issues, ['non_vi_script'])
  })
})
