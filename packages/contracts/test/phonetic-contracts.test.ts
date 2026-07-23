import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  normalizePhonetic,
  phoneticSchema,
  tryNormalizePhonetic,
} from '../src/phonetic-contracts.ts'

describe('phonetic contracts', () => {
  it('normalizes raw, wrapped, and double-wrapped values idempotently', () => {
    assert.equal(normalizePhonetic(' fəˈnet.ɪk '), '/fəˈnet.ɪk/')
    assert.equal(normalizePhonetic('/fəˈnet.ɪk/'), '/fəˈnet.ɪk/')
    assert.equal(normalizePhonetic('//fəˈnet.ɪk//'), '/fəˈnet.ɪk/')
    assert.equal(normalizePhonetic(normalizePhonetic('fəˈnet.ɪk')), '/fəˈnet.ɪk/')
  })

  it('rejects empty and only-slash values', () => {
    for (const value of ['', '   ', '/', '//', '///']) {
      assert.equal(phoneticSchema.safeParse(value).success, false, value)
      assert.equal(tryNormalizePhonetic(value), null, value)
    }
  })

  it('rejects non-string values', () => {
    assert.equal(phoneticSchema.safeParse(null).success, false)
    assert.equal(phoneticSchema.safeParse(123).success, false)
    assert.equal(tryNormalizePhonetic(null), null)
    assert.equal(tryNormalizePhonetic(123), null)
  })
})
