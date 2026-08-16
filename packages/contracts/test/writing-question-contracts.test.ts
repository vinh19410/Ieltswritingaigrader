import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  GUIDE_SCHEMA_VERSION,
  guideSectionSchema,
  writingGuideResponseSchema,
} from '../src/writing-question-contracts.ts'

describe('guideSectionSchema', () => {
  it('parses an intro section', () => {
    const result = guideSectionSchema.parse({
      kind: 'intro',
      paraphraseHint: 'Many believe success stems from...',
      thesisHint: 'Hard work matters more than talent.',
    })
    assert.equal(result.kind, 'intro')
    if (result.kind === 'intro') assert.ok(result.paraphraseHint.length > 0)
  })

  it('parses a body section and defaults collocations to []', () => {
    const result = guideSectionSchema.parse({
      kind: 'body',
      title: 'Body 1',
      topicSentence: 'Hard work builds skill.',
      ideas: [
        { idea: 'Practice compounds', explain: 'Daily repetition...', example: 'Athletes', effect: 'Mastery' },
      ],
    })
    assert.equal(result.kind, 'body')
    if (result.kind === 'body') assert.deepEqual(result.collocations, [])
  })

  it('parses a body section with 2 ideas + connector + collocations', () => {
    const result = guideSectionSchema.parse({
      kind: 'body',
      title: 'Body 2',
      topicSentence: 'Talent alone is insufficient.',
      ideas: [
        { idea: 'A', explain: 'B', example: 'C', effect: 'D' },
        { idea: 'E', explain: 'F', example: 'G', effect: 'H' },
      ],
      connector: 'and',
      collocations: [{ phrase: 'in addition', meaning: 'thêm vào đó' }],
    })
    assert.equal(result.kind, 'body')
    if (result.kind === 'body') assert.equal(result.ideas.length, 2)
  })

  it('parses a conclusion section', () => {
    const result = guideSectionSchema.parse({
      kind: 'conclusion',
      summary: 'Tóm tắt luận điểm.',
      restate: 'Khẳng định lại quan điểm.',
    })
    assert.equal(result.kind, 'conclusion')
  })

  it('parses a paraphrasing section with multiple chains', () => {
    const result = guideSectionSchema.parse({
      kind: 'paraphrasing',
      chains: [['People talk loudly', "It's distracting"], ['X', 'Y', 'Z']],
    })
    assert.equal(result.kind, 'paraphrasing')
    if (result.kind === 'paraphrasing') assert.equal(result.chains.length, 2)
  })

  it('parses a generic section (legacy + Task 1 + fallback)', () => {
    const result = guideSectionSchema.parse({
      kind: 'generic',
      title: 'Phân tích đề',
      content: 'Đề thuộc dạng discussion.',
      items: [{ label: 'Quan điểm 1', text: '...' }],
    })
    assert.equal(result.kind, 'generic')
    if (result.kind === 'generic') assert.equal(result.items?.length, 1)
  })

  it('rejects an unknown kind', () => {
    assert.throws(() => guideSectionSchema.parse({ kind: 'mystery', title: 'x' }))
  })

  it('rejects an intro missing thesisHint', () => {
    assert.throws(() => guideSectionSchema.parse({ kind: 'intro', paraphraseHint: 'x' }))
  })

  it('rejects a body with more than 2 ideas', () => {
    assert.throws(() =>
      guideSectionSchema.parse({
        kind: 'body',
        title: 'Body 1',
        topicSentence: 'x',
        ideas: [
          { idea: 'a', explain: 'b', example: 'c', effect: 'd' },
          { idea: 'a', explain: 'b', example: 'c', effect: 'd' },
          { idea: 'a', explain: 'b', example: 'c', effect: 'd' },
        ],
      }),
    )
  })

  it('rejects a paraphrasing chain with fewer than 2 steps', () => {
    assert.throws(() =>
      guideSectionSchema.parse({ kind: 'paraphrasing', chains: [['only-one']] }),
    )
  })

  it('parses a t1-introduction section and rejects an empty paraphraseHint', () => {
    const result = guideSectionSchema.parse({
      kind: 't1-introduction',
      paraphraseHint: 'Đổi cấu trúc "the chart shows" thành "the chart compares".',
    })
    assert.equal(result.kind, 't1-introduction')
    assert.throws(() =>
      guideSectionSchema.parse({ kind: 't1-introduction', paraphraseHint: '' }),
    )
  })

  it('parses a t1-overview section for all 4 visual types and rejects unknown/empty', () => {
    for (const visualType of ['no-change', 'changes-over-time', 'map', 'process']) {
      const result = guideSectionSchema.parse({
        kind: 't1-overview',
        visualType,
        overviewHint: 'Chọn 2 đặc điểm nổi bật nhất.',
      })
      assert.equal(result.kind, 't1-overview')
      if (result.kind === 't1-overview') assert.equal(result.visualType, visualType)
    }
    assert.throws(() =>
      guideSectionSchema.parse({ kind: 't1-overview', visualType: 'static', overviewHint: 'h' }),
    )
    assert.throws(() =>
      guideSectionSchema.parse({ kind: 't1-overview', visualType: 'map', overviewHint: '' }),
    )
  })

  it('parses a t1-body section and rejects a missing dataGrouping', () => {
    const result = guideSectionSchema.parse({
      kind: 't1-body',
      title: 'Body 1',
      dataGrouping: 'Nhóm 2 danh mục lớn nhất.',
      comparisonFocus: 'So sánh khoảng cách giữa 2 nhóm.',
    })
    assert.equal(result.kind, 't1-body')
    assert.throws(() =>
      guideSectionSchema.parse({
        kind: 't1-body',
        title: 'Body 1',
        comparisonFocus: 'So sánh',
      }),
    )
  })
})

describe('writingGuideResponseSchema', () => {
  it('parses a full mixed-kind response with version', () => {
    const result = writingGuideResponseSchema.parse({
      questionId: 'abc',
      generatedAt: '2026-08-14T00:00:00.000Z',
      version: GUIDE_SCHEMA_VERSION,
      sections: [
        { kind: 'intro', paraphraseHint: 'p', thesisHint: 't' },
        {
          kind: 'body',
          title: 'Body 1',
          topicSentence: 'ts',
          ideas: [{ idea: 'i', explain: 'e', example: 'ex', effect: 'ef' }],
        },
        { kind: 'conclusion', summary: 's', restate: 'r' },
        { kind: 'paraphrasing', chains: [['a', 'b']] },
      ],
    })
    assert.equal(result.sections.length, 4)
    assert.equal(result.version, GUIDE_SCHEMA_VERSION)
  })

  it('accepts a response without version (cache miss shape)', () => {
    const result = writingGuideResponseSchema.parse({
      questionId: 'abc',
      generatedAt: '2026-08-14T00:00:00.000Z',
      sections: [{ kind: 'generic', title: 't', content: 'c' }],
    })
    assert.equal(result.version, undefined)
  })

  it('parses a full Task 1 teacher scaffold in the required order', () => {
    const result = writingGuideResponseSchema.parse({
      questionId: 'abc',
      generatedAt: '2026-08-15T00:00:00.000Z',
      version: GUIDE_SCHEMA_VERSION,
      sections: [
        { kind: 't1-introduction', paraphraseHint: 'Paraphrase đề bằng 1 câu.' },
        { kind: 't1-overview', visualType: 'changes-over-time', overviewHint: '2 xu hướng chính.' },
        { kind: 't1-body', title: 'Body 1', dataGrouping: 'Nhóm tăng', comparisonFocus: 'So sánh mức tăng.' },
        { kind: 't1-body', title: 'Body 2', dataGrouping: 'Nhóm giảm', comparisonFocus: 'So sánh mức giảm.' },
      ],
    })
    assert.equal(result.sections.length, 4)
    assert.deepEqual(
      result.sections.map((s) => s.kind),
      ['t1-introduction', 't1-overview', 't1-body', 't1-body'],
    )
  })
})

describe('GUIDE_SCHEMA_VERSION', () => {
  it('is a non-empty string suitable as a cache key', () => {
    assert.ok(typeof GUIDE_SCHEMA_VERSION === 'string' && GUIDE_SCHEMA_VERSION.length > 0)
    assert.match(GUIDE_SCHEMA_VERSION, /^[A-Za-z0-9_-]+$/)
  })
})
