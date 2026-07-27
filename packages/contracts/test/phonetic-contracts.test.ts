import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  looksLikeEnglishRespelling,
  normalizePhonetic,
  phoneticSchema,
  strictPhoneticSchema,
  tryNormalizePhonetic,
} from '../src/phonetic-contracts.ts'
import {
  generatedImprovedEssayCollocationsSchema,
  improvedEssayCollocationsCacheSchema,
} from '../src/grading-contracts.ts'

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

describe('looksLikeEnglishRespelling', () => {
  it('flags ALL-CAPS and hyphenated-CAPS respelling syllables', () => {
    for (const core of ['WAH-ching', 'kuhm-PEHRZ', 'prih-FUR', 'THUH']) {
      assert.equal(looksLikeEnglishRespelling(core), true, core)
    }
  })

  it('does not flag lowercase IPA or plain lowercase words', () => {
    for (const core of ['fəˈnet.ɪk', 'ðə bɑː tʃɑːt kəmˈpeəz', 'purchasing decisions', 'pay attention to']) {
      assert.equal(looksLikeEnglishRespelling(core), false, core)
    }
  })
})

describe('strict phonetic contract (generation only)', () => {
  it('passes valid IPA, including multi-word phrases', () => {
    assert.equal(strictPhoneticSchema.safeParse('/fəˈnet.ɪk/').success, true)
    assert.equal(strictPhoneticSchema.safeParse('/ðə bɑː tʃɑːt kəmˈpeəz/').success, true)
  })

  it('rejects English respelling that the loose schema would accept', () => {
    for (const value of ['/WAH-ching/', '/kuhm-PEHRZ/', '/prih-FUR/', '/THUH/']) {
      assert.equal(strictPhoneticSchema.safeParse(value).success, false, value)
      assert.equal(phoneticSchema.safeParse(value).success, true, value)
    }
  })

  it('rejects empty and only-slash values same as the loose schema', () => {
    for (const value of ['', '   ', '/', '//', '///']) {
      assert.equal(strictPhoneticSchema.safeParse(value).success, false, value)
    }
  })

  it('never tightens the shared phoneticSchema / tryNormalizePhonetic used by vocabulary cache reads', () => {
    assert.equal(phoneticSchema.safeParse('/WAH-ching/').success, true)
    assert.equal(tryNormalizePhonetic('WAH-ching'), '/WAH-ching/')
  })
})

describe('generation vs cache boundary for improved essay collocations', () => {
  const withPhonetic = (phonetic: string) => Array.from({ length: 10 }, (_, i) => ({
    phrase: `phrase ${i}`,
    phonetic,
    meaningVi: 'nghia',
  }))

  it('rejects English respelling on the generation-only collocation schema', () => {
    assert.equal(generatedImprovedEssayCollocationsSchema.safeParse(withPhonetic('/WAH-ching/')).success, false)
    assert.equal(generatedImprovedEssayCollocationsSchema.safeParse(withPhonetic('/fəˈnet.ɪk/')).success, true)
  })

  it('keeps the cache boundary schema loose so legacy respelling entries do not 500 on read', () => {
    assert.equal(improvedEssayCollocationsCacheSchema.safeParse(withPhonetic('/WAH-ching/')).success, true)
  })
})
