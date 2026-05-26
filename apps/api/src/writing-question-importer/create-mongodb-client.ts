import { MongoClient } from 'mongodb'
import type { WritingQuestionImportConfig } from './writing-question-import-schema.js'

export class WritingQuestionMongoConnectionError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'WritingQuestionMongoConnectionError'
  }
}

export function createMongoDbClient(
  config: WritingQuestionImportConfig,
): MongoClient {
  try {
    return new MongoClient(config.mongoUri, {
      appName: config.appName,
      serverSelectionTimeoutMS: config.serverSelectionTimeoutMs,
    })
  } catch {
    throw new WritingQuestionMongoConnectionError('Invalid MONGODB_URI')
  }
}

export async function connectMongoDbClient(client: MongoClient): Promise<void> {
  try {
    await client.connect()
  } catch {
    throw new WritingQuestionMongoConnectionError('Unable to connect to MongoDB')
  }
}
