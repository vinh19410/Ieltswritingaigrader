import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  TASK1_ESSAY_TYPES,
  TASK2_ESSAY_TYPES,
  adminWritingQuestionCreateSchema,
  adminWritingQuestionUpdateSchema,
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
