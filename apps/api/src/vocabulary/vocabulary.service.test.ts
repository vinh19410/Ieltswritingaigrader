import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { Db } from 'mongodb'
import { VocabularyService } from './vocabulary.service'

describe('VocabularyService', () => {
  it('returns canonical phonetic data without storage metadata', async () => {
    const service = new VocabularyService(createDb({
      _id: 'cache-id',
      createdAt: new Date(),
      word: 'academic',
      direction: 'en-vi',
      definition: 'học thuật',
      phonetic: '//ˌækəˈdemɪk//',
      partOfSpeech: 'adjective',
      examples: ['Academic writing requires precision.'],
      collocations: ['academic writing'],
      bandLevel: 'B7-8',
      writingTips: 'Dùng trong văn phong học thuật.',
      commonMistakes: 'Không dùng như danh từ.',
      synonyms: ['scholarly'],
    }))

    const response = await service.lookup(' Academic ', 'en-vi')

    assert.equal(response.result.phonetic, '/ˌækəˈdemɪk/')
    assert.deepEqual(Object.keys(response.result).sort(), [
      'bandLevel',
      'collocations',
      'commonMistakes',
      'definition',
      'direction',
      'examples',
      'partOfSpeech',
      'phonetic',
      'synonyms',
      'word',
      'writingTips',
    ])
  })

  it('fails closed for malformed cache data', async () => {
    const service = new VocabularyService(createDb({
      word: 'academic',
      direction: 'en-vi',
      definition: 'học thuật',
      phonetic: '//',
      partOfSpeech: 'adjective',
      examples: [],
      collocations: [],
      bandLevel: 'B7-8',
      writingTips: 'Dùng trong văn phong học thuật.',
      commonMistakes: 'Không dùng như danh từ.',
      synonyms: [],
    }))

    await assert.rejects(() => service.lookup('academic', 'en-vi'), /Cached vocabulary entry is invalid/)
  })
})

function createDb(document: Record<string, unknown>): Db {
  return {
    collection() {
      return { findOne: async () => document }
    },
  } as unknown as Db
}
