import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  TASK1_ESSAY_TYPES,
  TASK2_ESSAY_TYPES,
  adminWritingQuestionCreateSchema,
  adminWritingQuestionResponseSchema,
  adminWritingQuestionUpdateSchema,
  adminWritingQuestionsListResponseSchema,
  essayTypeSchema,
  type EssayType,
} from '../src/index.ts'

const baseCreate = {
  task: 'task1' as const,
  title: 'Title',
  prompt: 'Prompt',
}

describe('admin writing question type contracts', () => {
  it('routes every EssayType into exactly one of TASK1/TASK2 lists', () => {
    const routed = new Set<string>([...TASK1_ESSAY_TYPES, ...TASK2_ESSAY_TYPES])
    for (const value of essayTypeSchema.options) {
      assert.equal(routed.has(value), true, `missing route for ${value}`)
    }
    assert.equal(routed.size, essayTypeSchema.options.length)
    assert.equal(
      TASK1_ESSAY_TYPES.filter((t) => (TASK2_ESSAY_TYPES as readonly string[]).includes(t)).length,
      0,
    )
  })

  it('accepts enum type on create and rejects invalid type', () => {
    const ok = adminWritingQuestionCreateSchema.safeParse({
      ...baseCreate,
      type: 'bar chart',
    })
    assert.equal(ok.success, true)

    const bad = adminWritingQuestionCreateSchema.safeParse({
      ...baseCreate,
      type: 'not-a-type',
    })
    assert.equal(bad.success, false)
  })

  it('accepts optional enum type on update and rejects invalid type', () => {
    const ok = adminWritingQuestionUpdateSchema.safeParse({ type: 'opinion' satisfies EssayType })
    assert.equal(ok.success, true)

    const bad = adminWritingQuestionUpdateSchema.safeParse({ type: 'not-a-type' })
    assert.equal(bad.success, false)
  })
})

describe('admin writing questions list item contract', () => {
  const baseResponse = {
    id: '507f1f77bcf86cd799439011',
    task: 'task1' as const,
    type: 'bar chart',
    title: 'Title',
    prompt: 'Prompt',
    tags: [] as string[],
    status: 'draft' as const,
    createdAt: '2026-08-17T00:00:00.000Z',
    updatedAt: '2026-08-17T00:00:00.000Z',
    hasWritingGuide: false,
    hasCollocations: false,
    hasSampleEssay: false,
  }

  it('list items require a non-negative integer submissionCount', () => {
    const ok = adminWritingQuestionsListResponseSchema.safeParse({
      items: [{ ...baseResponse, submissionCount: 3 }],
      total: 1,
    })
    assert.equal(ok.success, true, `Schema validation failed: ${ok.success ? '' : JSON.stringify(ok.error?.issues)}`)

    const missing = adminWritingQuestionsListResponseSchema.safeParse({
      items: [baseResponse],
      total: 1,
    })
    assert.equal(missing.success, false)

    const negative = adminWritingQuestionsListResponseSchema.safeParse({
      items: [{ ...baseResponse, submissionCount: -1 }],
      total: 1,
    })
    assert.equal(negative.success, false)
  })

  it('keeps submissionCount off the mutation response contract', () => {
    assert.equal('submissionCount' in adminWritingQuestionResponseSchema.shape, false)
  })
})
