import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  loadWritingQuestionImportConfig,
  WritingQuestionImportConfigError,
} from './load-writing-question-import-config.js'

describe('loadWritingQuestionImportConfig', () => {
  it('requires MONGODB_URI', () => {
    assert.throws(
      () => loadWritingQuestionImportConfig({}),
      WritingQuestionImportConfigError,
    )
  })

  it('uses explicit database and collection names', () => {
    const config = loadWritingQuestionImportConfig(
      {
        MONGODB_DB_NAME: 'custom_db',
        MONGODB_URI: 'mongodb+srv://example.test/default_db',
      },
      { collectionName: 'custom_collection' },
    )

    assert.equal(config.dbName, 'custom_db')
    assert.equal(config.collectionName, 'custom_collection')
  })

  it('falls back to the database name in the URI', () => {
    const config = loadWritingQuestionImportConfig({
      MONGODB_URI: 'mongodb://localhost:27017/importer_db',
    })

    assert.equal(config.dbName, 'importer_db')
    assert.equal(config.collectionName, 'writing_questions')
  })
})
