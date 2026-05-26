import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createMongoDbClient } from './create-mongodb-client.js'
import { createWritingQuestionContentHash } from './create-writing-question-content-hash.js'
import { normalizeWritingQuestionRecord } from './normalize-writing-question-record.js'
import { createWritingQuestionRepository } from './writing-question-repository.js'
import type { WritingQuestionImportConfig } from './writing-question-import-schema.js'

const runIntegration =
  process.env.RUN_WRITING_QUESTIONS_IMPORTER_ATLAS_TESTS === 'true'

describe('writing question repository integration', { skip: !runIntegration }, () => {
  it('upserts records idempotently into an explicit test collection', async () => {
    const config = loadIntegrationConfig()
    const client = createMongoDbClient(config)
    await client.connect()

    try {
      await client.db(config.dbName).collection(config.collectionName).deleteMany({})

      const repository = createWritingQuestionRepository(client, config)
      await repository.ensureIndexes()

      const normalized = normalizeWritingQuestionRecord(
        {
          prompt: 'The chart shows the number of visitors to a local cinema.',
          task: 'Task 1',
          title: 'Cinema visitors',
          type: 'bar chart',
        },
        'integration-test',
      )
      const record = {
        ...normalized,
        contentHash: createWritingQuestionContentHash(normalized),
      }

      const first = await repository.upsertWritingQuestions([record])
      const second = await repository.upsertWritingQuestions([record])

      assert.equal(first.inserted, 1)
      assert.equal(second.inserted, 0)
      assert.equal(second.updated, 1)
    } finally {
      await client.db(config.dbName).collection(config.collectionName).deleteMany({})
      await client.close()
    }
  })
})

function loadIntegrationConfig(): WritingQuestionImportConfig {
  const mongoUri = process.env.MONGODB_URI
  const dbName = process.env.MONGODB_DB_NAME
  const collectionName = process.env.WRITING_QUESTIONS_IMPORTER_TEST_COLLECTION

  if (!mongoUri || !dbName || !collectionName?.includes('test')) {
    throw new Error(
      'Integration test requires MONGODB_URI, MONGODB_DB_NAME, and a test collection name',
    )
  }

  return {
    appName: 'writing-question-importer-integration-test',
    collectionName,
    dbName,
    mongoUri,
    serverSelectionTimeoutMs: 10_000,
  }
}
