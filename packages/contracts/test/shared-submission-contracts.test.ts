import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  buildShareUrlPath,
  createShareCommentSchema,
  createShareToken,
  sharedGradingResultSchema,
  sharedSubmissionSchema,
  submissionShareStateSchema,
  updateSubmissionShareSchema,
} from '../src/shared-submission-contracts.ts'

describe('shared submission contracts', () => {
  it('parses owner share state when enabled', () => {
    const parsed = submissionShareStateSchema.parse({
      enabled: true,
      shareToken: 'abc',
      shareUrlPath: '/shared/abc',
      updatedAt: '2026-07-20T00:00:00.000Z',
    })
    assert.equal(parsed.enabled, true)
    assert.equal(parsed.shareUrlPath, '/shared/abc')
  })

  it('accepts update body with enabled flag only', () => {
    assert.deepEqual(updateSubmissionShareSchema.parse({ enabled: false }), { enabled: false })
  })

  it('rejects empty and oversized comment content', () => {
    assert.equal(createShareCommentSchema.safeParse({ content: '   ', identityMode: 'public' }).success, false)
    assert.equal(
      createShareCommentSchema.safeParse({ content: 'x'.repeat(2001), identityMode: 'anonymous' }).success,
      false,
    )
    assert.equal(
      createShareCommentSchema.safeParse({ content: ' solid feedback ', identityMode: 'anonymous' }).success,
      true,
    )
  })

  it('rejects shared grading result that includes submissionId', () => {
    const base = minimalSharedGrading()
    assert.equal(sharedGradingResultSchema.safeParse(base).success, true)
    assert.equal(
      sharedGradingResultSchema.safeParse({ ...base, submissionId: '507f1f77bcf86cd799439011' }).success,
      false,
    )
  })

  it('parses shared submission without author fields', () => {
    const parsed = sharedSubmissionSchema.parse({
      shareToken: 'tok',
      canComment: false,
      essay: {
        content: 'Essay body',
        question: 'Q',
        task: 'task2',
        type: 'agree or disagree',
      },
      wordCount: 250,
      submittedAt: '2026-07-20T00:00:00.000Z',
      gradingResult: minimalSharedGrading(),
    })
    assert.equal(parsed.shareToken, 'tok')
    assert.equal(parsed.canComment, false)
    assert.equal('submissionId' in (parsed.gradingResult ?? {}), false)
  })

  it('creates opaque share tokens of at least 128 bits', () => {
    const fixed = createShareToken(() => Uint8Array.from({ length: 16 }, (_, i) => i + 1))
    assert.match(fixed, /^[A-Za-z0-9_-]+$/)
    // 16 bytes → 22 base64url chars without padding
    assert.equal(fixed.length, 22)

    const a = createShareToken()
    const b = createShareToken()
    assert.notEqual(a, b)
    assert.equal(buildShareUrlPath(a), `/shared/${a}`)
  })
})

function minimalSharedGrading() {
  const criterion = {
    band: 6.5,
    description: 'Adequate control with room to improve.',
    strengths: [{ text: 'ok', canUpgradeFurther: false, upgradeHint: '' }],
    weaknesses: ['"weak"'],
    suggestions: [{ problem: 'p', fix: 'f', explanation: 'e' }],
  }
  return {
    overallBand: 6.5,
    taskResponse: criterion,
    coherenceCohesion: criterion,
    lexicalResource: criterion,
    grammaticalRange: criterion,
    errors: [],
  }
}
