import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  updateUserSettingsRequestSchema,
  userSettingsSchema,
} from '../src/user-settings-contracts.ts'

describe('userSettingsSchema', () => {
  it('requires emailGradingPdf and emailGradingPdfPromptSeen to be booleans', () => {
    const parsed = userSettingsSchema.parse({
      targetBand: 7,
      currentBand: 6,
      onboardingCompleted: true,
      emailGradingPdf: false,
      emailGradingPdfPromptSeen: false,
    })
    assert.equal(parsed.emailGradingPdf, false)
    assert.equal(parsed.emailGradingPdfPromptSeen, false)
  })

  it('rejects a payload missing the auto-email fields', () => {
    assert.throws(() =>
      userSettingsSchema.parse({
        targetBand: null,
        currentBand: null,
        onboardingCompleted: false,
      }),
    )
  })

  it('rejects non-boolean values for the auto-email fields', () => {
    assert.throws(() =>
      userSettingsSchema.parse({
        targetBand: null,
        currentBand: null,
        onboardingCompleted: false,
        emailGradingPdf: 'yes',
        emailGradingPdfPromptSeen: false,
      }),
    )
  })
})

describe('updateUserSettingsRequestSchema', () => {
  it('accepts a partial update touching only emailGradingPdf', () => {
    const parsed = updateUserSettingsRequestSchema.parse({ emailGradingPdf: true })
    assert.equal(parsed.emailGradingPdf, true)
    assert.equal(parsed.emailGradingPdfPromptSeen, undefined)
  })

  it('accepts a partial update touching only emailGradingPdfPromptSeen', () => {
    const parsed = updateUserSettingsRequestSchema.parse({ emailGradingPdfPromptSeen: true })
    assert.equal(parsed.emailGradingPdfPromptSeen, true)
    assert.equal(parsed.emailGradingPdf, undefined)
  })

  it('accepts an empty payload (no-op update)', () => {
    const parsed = updateUserSettingsRequestSchema.parse({})
    assert.deepEqual(parsed, {})
  })

  it('rejects a non-boolean emailGradingPdf', () => {
    assert.throws(() => updateUserSettingsRequestSchema.parse({ emailGradingPdf: 'true' }))
  })
})
