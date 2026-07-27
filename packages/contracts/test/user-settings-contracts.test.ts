import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  updateUserSettingsRequestSchema,
  userSettingsSchema,
} from '../src/user-settings-contracts.ts'

describe('userSettingsSchema', () => {
  it('requires emailGradingPdf to be a boolean', () => {
    const parsed = userSettingsSchema.parse({
      targetBand: 7,
      currentBand: 6,
      onboardingCompleted: true,
      emailGradingPdf: false,
    })
    assert.equal(parsed.emailGradingPdf, false)
  })

  it('rejects a payload missing emailGradingPdf', () => {
    assert.throws(() =>
      userSettingsSchema.parse({
        targetBand: null,
        currentBand: null,
        onboardingCompleted: false,
      }),
    )
  })

  it('rejects a non-boolean emailGradingPdf', () => {
    assert.throws(() =>
      userSettingsSchema.parse({
        targetBand: null,
        currentBand: null,
        onboardingCompleted: false,
        emailGradingPdf: 'yes',
      }),
    )
  })
})

describe('updateUserSettingsRequestSchema', () => {
  it('accepts a partial update touching only emailGradingPdf', () => {
    const parsed = updateUserSettingsRequestSchema.parse({ emailGradingPdf: true })
    assert.equal(parsed.emailGradingPdf, true)
  })

  it('accepts an empty payload (no-op update)', () => {
    const parsed = updateUserSettingsRequestSchema.parse({})
    assert.deepEqual(parsed, {})
  })

  it('rejects a non-boolean emailGradingPdf', () => {
    assert.throws(() => updateUserSettingsRequestSchema.parse({ emailGradingPdf: 'true' }))
  })
})
