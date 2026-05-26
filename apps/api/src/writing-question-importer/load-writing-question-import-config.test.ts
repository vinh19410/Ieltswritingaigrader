import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import {
  loadWritingQuestionImportConfig,
  loadWritingQuestionImportEnvFiles,
  WritingQuestionImportConfigError,
} from './load-writing-question-import-config.js'

describe('loadWritingQuestionImportConfig', () => {
  it('requires MONGODB_URI', () => {
    assert.throws(
      () => loadWritingQuestionImportConfig({}),
      WritingQuestionImportConfigError,
    )
  })

  it('loads config values from env files', () => {
    const previousMongoUri = process.env.MONGODB_URI
    const previousDbName = process.env.MONGODB_DB_NAME
    const tempDir = mkdtempSync(join(tmpdir(), 'writing-question-env-'))
    const preferredEnvPath = join(tempDir, 'preferred.env')
    const fallbackEnvPath = join(tempDir, 'fallback.env')

    delete process.env.MONGODB_URI
    delete process.env.MONGODB_DB_NAME
    writeFileSync(
      preferredEnvPath,
      'MONGODB_URI=mongodb://localhost:27017/preferred_db\n',
    )
    writeFileSync(
      fallbackEnvPath,
      'MONGODB_URI=mongodb://localhost:27017/fallback_db\nMONGODB_DB_NAME=fallback_db\n',
    )

    try {
      loadWritingQuestionImportEnvFiles([
        join(tempDir, 'missing.env'),
        preferredEnvPath,
        fallbackEnvPath,
      ])

      const config = loadWritingQuestionImportConfig(process.env)

      assert.equal(config.mongoUri, 'mongodb://localhost:27017/preferred_db')
      assert.equal(config.dbName, 'fallback_db')
    } finally {
      restoreEnvValue('MONGODB_URI', previousMongoUri)
      restoreEnvValue('MONGODB_DB_NAME', previousDbName)
      rmSync(tempDir, { force: true, recursive: true })
    }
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

function restoreEnvValue(key: string, value: string | undefined): void {
  if (value === undefined) {
    delete process.env[key]
    return
  }

  process.env[key] = value
}
