import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  adminCollocationsPatchSchema,
  adminCollocationsSurfaceResponseSchema,
  adminSampleEssayPatchSchema,
  adminSampleEssaySurfaceResponseSchema,
  adminSurfaceCascadeSchema,
  adminWritingGuidePatchSchema,
  adminWritingGuideSurfaceResponseSchema,
  adminWritingQuestionResponseSchema,
  type GuideSection,
} from '../src/index.ts'

/**
 * One section per guide kind. Contract-level validation only checks per-section
 * shape (task parity is an API-parser concern), so all eight kinds can ride in
 * a single sections array.
 */
const allGuideKinds: GuideSection[] = [
  { kind: 'intro', paraphraseHint: 'Giới thiệu', thesisHint: 'Luận điểm' },
  {
    kind: 'body',
    title: 'Body 1',
    topicSentence: 'Topic sentence',
    ideas: [{ idea: 'i', explain: 'e', example: 'x', effect: 'f' }],
    collocations: [],
  },
  { kind: 'conclusion', summary: 'Tóm tắt', restate: 'Khẳng định lại' },
  { kind: 'paraphrasing', chains: [['a rises', 'b increases']] },
  { kind: 't1-introduction', paraphraseHint: 'Paraphrase' },
  { kind: 't1-overview', visualType: 'changes-over-time', overviewHint: 'Hai xu hướng chính' },
  { kind: 't1-body', title: 'Body 1', dataGrouping: 'd', comparisonFocus: 'c' },
  { kind: 'generic', title: 'Tiêu đề', content: 'Nội dung' },
]

describe('admin learning content patch contracts', () => {
  it('accepts all eight guide section kinds', () => {
    const parsed = adminWritingGuidePatchSchema.safeParse({ sections: allGuideKinds })
    assert.equal(parsed.success, true)
  })

  it('rejects empty sections/groups arrays', () => {
    assert.equal(adminWritingGuidePatchSchema.safeParse({ sections: [] }).success, false)
    assert.equal(adminCollocationsPatchSchema.safeParse({ groups: [] }).success, false)
    assert.equal(adminSampleEssayPatchSchema.safeParse({ sections: [] }).success, false)
  })

  it('rejects server-owned stamp fields on every patch body (strict)', () => {
    const forbiddenStamps = [
      { generatedAt: '2026-08-17T00:00:00.000Z' },
      { version: '2026-08-16-v1' },
      { sourceHash: 'abc123' },
      { questionId: '507f1f77bcf86cd799439011' },
    ]

    for (const extra of forbiddenStamps) {
      assert.equal(
        adminWritingGuidePatchSchema.safeParse({ sections: allGuideKinds, ...extra }).success,
        false,
        `guide patch must reject ${Object.keys(extra)[0]}`,
      )
      assert.equal(
        adminCollocationsPatchSchema.safeParse({
          groups: [{ category: 'Nhóm', items: [{ phrase: 'p', meaning: 'm' }] }],
          ...extra,
        }).success,
        false,
        `collocations patch must reject ${Object.keys(extra)[0]}`,
      )
      assert.equal(
        adminSampleEssayPatchSchema.safeParse({
          sections: [{ id: 'introduction', content: 'text' }],
          ...extra,
        }).success,
        false,
        `sample essay patch must reject ${Object.keys(extra)[0]}`,
      )
    }
  })

  it('accepts a minimal valid collocations and sample essay patch', () => {
    assert.equal(
      adminCollocationsPatchSchema.safeParse({
        groups: [{ category: 'Nhóm', items: [{ phrase: 'p', meaning: 'm' }] }],
      }).success,
      true,
    )
    assert.equal(
      adminSampleEssayPatchSchema.safeParse({
        sections: [{ id: 'introduction', content: 'text' }],
      }).success,
      true,
    )
  })
})

describe('admin learning content surface response contracts', () => {
  it('parses a guide surface response with validity and cascade', () => {
    const parsed = adminWritingGuideSurfaceResponseSchema.safeParse({
      questionId: '507f1f77bcf86cd799439011',
      sections: allGuideKinds,
      generatedAt: '2026-08-17T00:00:00.000Z',
      version: '2026-08-16-v1',
      validity: 'current',
      cascade: { sampleEssayStale: true, publicWillLazyRegenerate: true },
    })
    assert.equal(parsed.success, true)
  })

  it('keeps cascade optional on guide and collocations surfaces', () => {
    assert.equal(
      adminWritingGuideSurfaceResponseSchema.safeParse({
        questionId: '507f1f77bcf86cd799439011',
        sections: allGuideKinds,
        generatedAt: '2026-08-17T00:00:00.000Z',
        validity: 'stale',
      }).success,
      true,
    )
    assert.equal(
      adminCollocationsSurfaceResponseSchema.safeParse({
        questionId: '507f1f77bcf86cd799439011',
        groups: [{ category: 'Nhóm', items: [{ phrase: 'p', meaning: 'm' }] }],
        generatedAt: '2026-08-17T00:00:00.000Z',
        validity: 'stale',
      }).success,
      true,
    )
  })

  it('requires the source discriminator on the sample essay surface', () => {
    assert.equal(
      adminSampleEssaySurfaceResponseSchema.safeParse({
        questionId: '507f1f77bcf86cd799439011',
        sections: [{ id: 'introduction', content: 'text' }],
        generatedAt: '2026-08-17T00:00:00.000Z',
        validity: 'legacy',
        source: 'legacy',
      }).success,
      true,
    )
    assert.equal(
      adminSampleEssaySurfaceResponseSchema.safeParse({
        questionId: '507f1f77bcf86cd799439011',
        sections: [{ id: 'introduction', content: 'text' }],
        generatedAt: '2026-08-17T00:00:00.000Z',
        validity: 'current',
      }).success,
      false,
    )
  })

  it('cascade requires both booleans', () => {
    assert.equal(
      adminSurfaceCascadeSchema.safeParse({ sampleEssayStale: true }).success,
      false,
    )
  })

  it('never leaks cache or hash fields through the metadata response schema', () => {
    const shape = adminWritingQuestionResponseSchema.shape
    for (const key of [
      'writingGuide',
      'collocationSuggestions',
      'sampleEssay',
      'sampleEssayFrameworks',
      'sourceHash',
      'contentHash',
      'rawPayload',
    ]) {
      assert.equal(key in shape, false, `${key} must stay off the metadata response`)
    }
  })
})
