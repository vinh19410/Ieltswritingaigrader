import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { checkGuideTeacherLanguage } from './writing-guide-language-check.js'

const C2_ENGLISH_TASK1: unknown[] = [
  {
    kind: 't1-introduction',
    paraphraseHint: 'Paraphrase the chart showing Australian new car sales in one sentence.',
  },
  {
    kind: 't1-overview',
    visualType: 'no-change',
    overviewHint: 'Write a qualitative overview of the main shares without quoting figures.',
  },
  {
    kind: 't1-body',
    title: 'Body 1',
    dataGrouping: 'Group the largest categories together in this paragraph.',
    comparisonFocus: 'Compare the highest share against the next largest brand.',
  },
  {
    kind: 't1-body',
    title: 'Body 2',
    dataGrouping: 'Group the remaining smaller brands in the second paragraph.',
    comparisonFocus: 'Compare the lowest shares and any similar proportions.',
  },
]

const C0_MIXED_TASK1: unknown[] = [
  {
    kind: 't1-introduction',
    paraphraseHint:
      "Viết một câu duy nhất, đổi từ 'change in number of people engaged' thành 'how many Australians took part'.",
  },
  {
    kind: 't1-overview',
    visualType: 'changes-over-time',
    overviewHint: 'Nêu hai đặc điểm nổi bật nhất, không ghi số liệu.',
  },
  {
    kind: 't1-body',
    title: 'Body 1',
    dataGrouping: 'Nhóm các môn có tỷ lệ cao vào đoạn này.',
    comparisonFocus: 'So sánh môn lớn nhất với môn đứng sau.',
  },
  {
    kind: 't1-body',
    title: 'Body 2',
    dataGrouping: 'Nhóm các môn còn lại vào đoạn hai.',
    comparisonFocus: 'So sánh các tỷ lệ thấp và điểm giống nhau.',
  },
]

const VALID_TASK2: unknown[] = [
  { kind: 'intro', paraphraseHint: 'Nhiều người tin...', thesisHint: 'Cần nỗ lực hơn.' },
  {
    kind: 'body',
    title: 'Body 1',
    topicSentence: 'Cần chăm chỉ.',
    ideas: [{ idea: 'Luyện tập', explain: 'Mỗi ngày', example: 'VĐV', effect: 'Giỏi lên' }],
    connector: 'and',
  },
  {
    kind: 'body',
    title: 'Body 2',
    topicSentence: 'Tài năng thôi chưa đủ.',
    ideas: [{ idea: 'Thiếu rèn', explain: 'Mất kỹ năng', example: 'Thần đồng', effect: 'Lu mờ' }],
  },
  { kind: 'conclusion', summary: 'Tóm lại.', restate: 'Nỗ lực quyết định.' },
  { kind: 'paraphrasing', chains: [['People talk loudly', "It's distracting"]] },
]

describe('checkGuideTeacherLanguage', () => {
  it('fails a c2-shape Task 1 whose six checked fields are English instructions', () => {
    assert.equal(checkGuideTeacherLanguage(C2_ENGLISH_TASK1).ok, false)
  })

  it('passes a c0-shape Task 1 with Vietnamese frame plus quoted English map', () => {
    assert.equal(checkGuideTeacherLanguage(C0_MIXED_TASK1).ok, true)
  })

  it('fails when a checked field is one long quoted-English span', () => {
    const quotedOnly = [
      {
        kind: 't1-introduction',
        paraphraseHint: '"Paraphrase the chart showing Australian new car sales in one sentence."',
      },
      C0_MIXED_TASK1[1],
      C0_MIXED_TASK1[2],
      C0_MIXED_TASK1[3],
    ]
    assert.equal(checkGuideTeacherLanguage(quotedOnly).ok, false)
  })

  it('passes an unquoted English island when the field still has a Vietnamese diacritic', () => {
    const mixed = structuredClone(C0_MIXED_TASK1)
    mixed[0] = {
      kind: 't1-introduction',
      paraphraseHint: 'Viết một câu duy nhất, giữ club members và general public.',
    } as unknown
    assert.equal(checkGuideTeacherLanguage(mixed).ok, true)
  })

  it('passes a Task 2 guide with Vietnamese hints, English chains, and Body titles', () => {
    assert.equal(checkGuideTeacherLanguage(VALID_TASK2).ok, true)
  })

  it('fails a long unquoted academic opener used as the whole hint', () => {
    const unquotedOpener = structuredClone(VALID_TASK2)
    unquotedOpener[0] = {
      kind: 'intro',
      paraphraseHint: 'It is widely acknowledged that this trend harms students.',
      thesisHint: 'Cần nỗ lực hơn.',
    } as unknown
    assert.equal(checkGuideTeacherLanguage(unquotedOpener).ok, false)
  })

  it('skips title, visualType, connector, and paraphrasing chains', () => {
    const skippedEnglish = structuredClone(VALID_TASK2)
    skippedEnglish[1] = { ...(skippedEnglish[1] as object), title: 'Body 1', connector: 'and' }
    skippedEnglish[2] = { ...(skippedEnglish[2] as object), title: 'Body 2' }
    skippedEnglish[4] = {
      kind: 'paraphrasing',
      chains: [['Noise levels rise sharply', 'Concentration becomes difficult']],
    }
    const withVisual = [
      ...C0_MIXED_TASK1.slice(0, 1),
      { kind: 't1-overview', visualType: 'no-change', overviewHint: 'Nêu hai đặc điểm nổi bật.' },
      ...C0_MIXED_TASK1.slice(2),
    ]
    assert.equal(checkGuideTeacherLanguage(skippedEnglish).ok, true)
    assert.equal(checkGuideTeacherLanguage(withVisual).ok, true)
  })

  it('skips a short Latin field with no diacritics', () => {
    const short = structuredClone(VALID_TASK2)
    short[1] = {
      ...(short[1] as object),
      topicSentence: 'ok',
      ideas: [{ idea: 'p', explain: 'Mỗi ngày', example: 'VĐV', effect: 'Giỏi lên' }],
    }
    assert.equal(checkGuideTeacherLanguage(short).ok, true)
  })
})
