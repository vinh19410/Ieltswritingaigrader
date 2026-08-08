import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createMongoDbClient } from './create-mongodb-client'
import { createWritingQuestionContentHash } from './create-writing-question-content-hash'
import { normalizeWritingQuestionRecord } from './normalize-writing-question-record'
import { createWritingQuestionRepository } from './writing-question-repository'
import type { WritingQuestionImportConfig } from './writing-question-import-schema'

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

  it('preserves published status and still updates content fields on re-import', async () => {
    const config = loadIntegrationConfig()
    const client = createMongoDbClient(config)
    await client.connect()

    try {
      const collection = client.db(config.dbName).collection(config.collectionName)
      await collection.deleteMany({})

      const repository = createWritingQuestionRepository(client, config)
      await repository.ensureIndexes()

      const normalized = normalizeWritingQuestionRecord(
        {
          imageUrl: 'https://example.com/re-imported-chart.png',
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

      const seededAt = new Date('2024-01-01T00:00:00.000Z')
      await collection.insertOne({
        contentHash: record.contentHash,
        createdAt: seededAt,
        difficulty: record.difficulty,
        imageUrl: 'https://example.com/outdated-chart.png',
        importedAt: seededAt,
        prompt: 'Outdated prompt text before re-import.',
        rawPayload: record.rawPayload,
        sampleAnswer: record.sampleAnswer,
        sourceName: record.sourceName,
        sourceUrl: record.sourceUrl,
        status: 'published',
        tags: ['outdated-tag'],
        task: record.task,
        title: 'Outdated title before re-import',
        type: record.type,
        updatedAt: seededAt,
      })

      const result = await repository.upsertWritingQuestions([record])
      const updatedDoc = await collection.findOne({ contentHash: record.contentHash })

      assert.equal(result.inserted, 0)
      assert.equal(result.updated, 1)
      assert.ok(updatedDoc, 'expected re-imported document to still exist')
      assert.equal(updatedDoc?.status, 'published')
      assert.equal(updatedDoc?.title, record.title)
      assert.equal(updatedDoc?.prompt, record.prompt)
      assert.deepEqual(updatedDoc?.tags, record.tags)
      assert.equal(updatedDoc?.imageUrl, record.imageUrl)
      assert.notEqual(updatedDoc?.updatedAt.getTime(), seededAt.getTime())
      assert.notEqual(updatedDoc?.importedAt.getTime(), seededAt.getTime())
      assert.equal(updatedDoc?.createdAt.getTime(), seededAt.getTime())
    } finally {
      await client.db(config.dbName).collection(config.collectionName).deleteMany({})
      await client.close()
    }
  })

  it('sets status to draft when inserting a brand-new record', async () => {
    const config = loadIntegrationConfig()
    const client = createMongoDbClient(config)
    await client.connect()

    try {
      const collection = client.db(config.dbName).collection(config.collectionName)
      await collection.deleteMany({})

      const repository = createWritingQuestionRepository(client, config)
      await repository.ensureIndexes()

      const normalized = normalizeWritingQuestionRecord(
        {
          prompt: 'Some people think fresh food is better than frozen food. Discuss.',
          task: 'Task 2',
          title: 'Fresh vs frozen food',
          type: 'opinion',
        },
        'integration-test',
      )
      const record = {
        ...normalized,
        contentHash: createWritingQuestionContentHash(normalized),
      }

      const result = await repository.upsertWritingQuestions([record])
      const insertedDoc = await collection.findOne({ contentHash: record.contentHash })

      assert.equal(result.inserted, 1)
      assert.equal(result.updated, 0)
      assert.equal(insertedDoc?.status, 'draft')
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
