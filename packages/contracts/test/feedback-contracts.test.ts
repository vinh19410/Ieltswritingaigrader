import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  createFeedbackRequestSchema,
  createFeedbackResponseSchema,
  feedbackTypeSchema,
} from '../src/feedback-contracts.ts'

describe('feedback contracts', () => {
  it('accepts valid request with required fields', () => {
    const parsed = createFeedbackRequestSchema.parse({
      type: 'bug',
      message: 'The submit button is hard to find on mobile landscape.',
    })
    assert.equal(parsed.type, 'bug')
    assert.equal(parsed.message, 'The submit button is hard to find on mobile landscape.')
    assert.equal(parsed.allowContact, undefined)
  })

  it('trims message and accepts optional context + allowContact', () => {
    const parsed = createFeedbackRequestSchema.parse({
      type: 'improvement',
      message: '  Please add keyboard shortcuts for criteria tabs.  ',
      allowContact: true,
      context: {
        path: '/submit/abc',
        locale: 'vi',
        appVersion: '1.2.3',
      },
    })
    assert.equal(parsed.message, 'Please add keyboard shortcuts for criteria tabs.')
    assert.equal(parsed.allowContact, true)
    assert.deepEqual(parsed.context, {
      path: '/submit/abc',
      locale: 'vi',
      appVersion: '1.2.3',
    })
  })

  it('rejects blank, short, and oversized messages', () => {
    assert.equal(
      createFeedbackRequestSchema.safeParse({ type: 'other', message: '   ' }).success,
      false,
    )
    assert.equal(
      createFeedbackRequestSchema.safeParse({ type: 'other', message: 'too short' }).success,
      false,
    )
    assert.equal(
      createFeedbackRequestSchema.safeParse({ type: 'other', message: 'x'.repeat(1001) }).success,
      false,
    )
    assert.equal(
      createFeedbackRequestSchema.safeParse({ type: 'other', message: 'x'.repeat(10) }).success,
      true,
    )
  })

  it('rejects unknown feedback types', () => {
    assert.equal(
      createFeedbackRequestSchema.safeParse({
        type: 'billing',
        message: 'Valid length message here.',
      }).success,
      false,
    )
    for (const type of feedbackTypeSchema.options) {
      assert.equal(
        createFeedbackRequestSchema.safeParse({
          type,
          message: 'Valid length message here.',
        }).success,
        true,
      )
    }
  })

  it('does not declare client identity or timestamp fields on request schema', () => {
    const shape = createFeedbackRequestSchema.shape
    assert.equal('userId' in shape, false)
    assert.equal('createdAt' in shape, false)
    assert.equal('_id' in shape, false)
  })

  it('strips unknown identity and essay fields from parsed request data', () => {
    const parsed = createFeedbackRequestSchema.parse({
      type: 'other',
      message: 'Valid length message for strip regression check.',
      userId: 'attacker',
      createdAt: '2020-01-01T00:00:00.000Z',
      essay: 'secret essay body',
      question: 'secret prompt',
    } as Record<string, unknown>)
    assert.equal('userId' in parsed, false)
    assert.equal('createdAt' in parsed, false)
    assert.equal('essay' in parsed, false)
    assert.equal('question' in parsed, false)
  })

  it('parses minimal created response', () => {
    const parsed = createFeedbackResponseSchema.parse({ id: '507f1f77bcf86cd799439011' })
    assert.equal(parsed.id, '507f1f77bcf86cd799439011')
    assert.equal(createFeedbackResponseSchema.safeParse({}).success, false)
  })
})
