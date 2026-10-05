import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  adminFeedbackItemSchema,
  adminFeedbackListQuerySchema,
  adminFeedbackListResponseSchema,
  adminFeedbackSetStatusSchema,
  adminMeResponseSchema,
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

  it('admin feedback list query defaults page/limit and coerces strings', () => {
    const empty = adminFeedbackListQuerySchema.parse({})
    assert.equal(empty.page, 1)
    assert.equal(empty.limit, 20)

    const coerced = adminFeedbackListQuerySchema.parse({ page: '2', limit: '10' })
    assert.equal(coerced.page, 2)
    assert.equal(coerced.limit, 10)
  })

  it('rejects invalid admin feedback list query bounds', () => {
    assert.equal(adminFeedbackListQuerySchema.safeParse({ page: 0 }).success, false)
    assert.equal(adminFeedbackListQuerySchema.safeParse({ limit: 0 }).success, false)
    assert.equal(adminFeedbackListQuerySchema.safeParse({ limit: 51 }).success, false)
  })

  it('parses admin feedback list response', () => {
    const parsed = adminFeedbackListResponseSchema.parse({
      items: [
        {
          id: '507f1f77bcf86cd799439011',
          userId: 'user_1',
          type: 'bug',
          message: 'Something broke on results page.',
          allowContact: false,
          context: { path: '/results' },
          createdAt: '2026-07-23T00:00:00.000Z',
          status: 'pending',
          processedAt: null,
        },
      ],
      total: 1,
      page: 1,
      limit: 20,
      totalPages: 1,
    })
    assert.equal(parsed.items.length, 1)
    assert.equal(parsed.items[0]?.type, 'bug')
  })

  it('parses admin me response with required role', () => {
    assert.deepEqual(adminMeResponseSchema.parse({ ok: true, role: 'admin' }), {
      ok: true,
      role: 'admin',
    })
    assert.deepEqual(
      adminMeResponseSchema.parse({ ok: true, role: 'content-editor' }),
      { ok: true, role: 'content-editor' },
    )
    assert.equal(adminMeResponseSchema.safeParse({ ok: false, role: 'admin' }).success, false)
  })

  it('rejects admin me response with missing or unknown role', () => {
    assert.equal(adminMeResponseSchema.safeParse({ ok: true }).success, false)
    assert.equal(
      adminMeResponseSchema.safeParse({ ok: true, role: 'superadmin' }).success,
      false,
    )
  })

  it('accepts optional screen and opaque exercise ids', () => {
    const parsed = createFeedbackRequestSchema.parse({
      type: 'bug',
      message: 'Valid length message for context ids.',
      context: {
        path: '/results',
        screen: 'results',
        questionId: 'custom',
        submissionId: '507f1f77bcf86cd799439011',
        fullTestSessionId: 'ft-session-1',
        task1QuestionId: 'fallback-task1-housing',
        task2QuestionId: 'abc123',
      },
    })
    assert.equal(parsed.context?.screen, 'results')
    assert.equal(parsed.context?.questionId, 'custom')
    assert.equal(parsed.context?.task1QuestionId, 'fallback-task1-housing')
  })

  it('accepts null id slices without rejecting the whole POST', () => {
    const parsed = createFeedbackRequestSchema.parse({
      type: 'other',
      message: 'Valid length message for null ids.',
      context: {
        path: '/results',
        questionId: null,
        submissionId: null,
      },
    })
    assert.equal('questionId' in (parsed.context ?? {}), false)
    assert.equal('submissionId' in (parsed.context ?? {}), false)
  })

  it('strips unknown nested context keys', () => {
    const parsed = createFeedbackRequestSchema.parse({
      type: 'other',
      message: 'Valid length message for strip test.',
      context: {
        path: '/results',
        questionTitle: 'secret',
        essay: 'secret',
        query: '?x=1',
        search: 'tab=custom',
        prompt: 'secret',
        grading: 'secret',
        tab: 'custom',
        revise: true,
      } as Record<string, unknown>,
    })
    assert.equal('questionTitle' in (parsed.context ?? {}), false)
    assert.equal('essay' in (parsed.context ?? {}), false)
    assert.equal('query' in (parsed.context ?? {}), false)
    assert.equal('tab' in (parsed.context ?? {}), false)
  })

  it('rejects unknown screen values and oversized ids', () => {
    for (const screen of ['leaderboard', 'full_test', 'checkout']) {
      assert.equal(
        createFeedbackRequestSchema.safeParse({
          type: 'other',
          message: 'Valid length message for screen reject.',
          context: { screen },
        }).success,
        false,
      )
    }
    assert.equal(
      createFeedbackRequestSchema.safeParse({
        type: 'other',
        message: 'Valid length message for id reject.',
        context: { questionId: 'x'.repeat(65) },
      }).success,
      false,
    )
  })

  it('parses legacy admin feedback item with path-only context', () => {
    const parsed = createFeedbackRequestSchema.parse({
      type: 'bug',
      message: 'Legacy context still valid here.',
      context: { path: '/results' },
    })
    assert.deepEqual(parsed.context, { path: '/results' })
  })
  it('accepts pending and processed list query status and omits cleanly', () => {
    assert.equal(adminFeedbackListQuerySchema.safeParse({}).success, true)
    assert.equal(adminFeedbackListQuerySchema.parse({}).status, undefined)
    assert.equal(adminFeedbackListQuerySchema.parse({ status: 'pending' }).status, 'pending')
    assert.equal(adminFeedbackListQuerySchema.parse({ status: 'processed' }).status, 'processed')
    assert.equal(adminFeedbackListQuerySchema.safeParse({ status: 'all' }).success, false)
    assert.equal(adminFeedbackListQuerySchema.safeParse({ status: '' }).success, false)
  })

  it('requires status and processedAt on admin feedback items', () => {
    const base = {
      id: '507f1f77bcf86cd799439011',
      userId: 'user_1',
      type: 'bug',
      message: 'Something broke on results page.',
      allowContact: false,
      context: { path: '/results' },
      createdAt: '2026-07-23T00:00:00.000Z',
    }

    assert.equal(adminFeedbackItemSchema.safeParse(base).success, false)

    const pending = adminFeedbackItemSchema.parse({ ...base, status: 'pending', processedAt: null })
    assert.equal(pending.status, 'pending')
    assert.equal(pending.processedAt, null)

    const processed = adminFeedbackItemSchema.parse({
      ...base,
      status: 'processed',
      processedAt: '2026-07-24T00:00:00.000Z',
    })
    assert.equal(processed.status, 'processed')
    assert.equal(processed.processedAt, '2026-07-24T00:00:00.000Z')

    assert.equal(
      adminFeedbackItemSchema.safeParse({ ...base, status: 'archived', processedAt: null }).success,
      false,
    )
  })

  it('accepts both enum values on set-status body and rejects garbage', () => {
    assert.equal(adminFeedbackSetStatusSchema.parse({ status: 'pending' }).status, 'pending')
    assert.equal(adminFeedbackSetStatusSchema.parse({ status: 'processed' }).status, 'processed')
    assert.equal(adminFeedbackSetStatusSchema.safeParse({ status: 'done' }).success, false)
    assert.equal(adminFeedbackSetStatusSchema.safeParse({}).success, false)
    assert.equal(adminFeedbackSetStatusSchema.safeParse({ status: 'pending', extra: 1 }).success, true)
  })
})
