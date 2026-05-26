import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { MongoClient } from 'mongodb'
import {
  connectMongoDbClient,
  createMongoDbClient,
  WritingQuestionMongoConnectionError,
} from './create-mongodb-client.js'

describe('createMongoDbClient', () => {
  it('redacts invalid URI details', () => {
    assert.throws(
      () =>
        createMongoDbClient({
          appName: 'test',
          collectionName: 'writing_questions',
          dbName: 'test_db',
          mongoUri: 'not-a-mongodb-uri',
          serverSelectionTimeoutMs: 100,
        }),
      WritingQuestionMongoConnectionError,
    )
  })

  it('redacts connection failure details', async () => {
    const client = {
      connect: async () => {
        throw new Error('driver included sensitive connection detail')
      },
    } as unknown as MongoClient

    await assert.rejects(
      () => connectMongoDbClient(client),
      (error: unknown) =>
        error instanceof WritingQuestionMongoConnectionError &&
        error.message === 'Unable to connect to MongoDB',
    )
  })
})
