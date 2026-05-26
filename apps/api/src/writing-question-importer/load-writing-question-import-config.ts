import {
  defaultMongoAppName,
  defaultMongoDbName,
  defaultMongoServerSelectionTimeoutMs,
  defaultWritingQuestionsCollectionName,
  type WritingQuestionImportConfig,
} from './writing-question-import-schema.js'

export interface LoadWritingQuestionImportConfigOptions {
  collectionName?: string
}

export class WritingQuestionImportConfigError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'WritingQuestionImportConfigError'
  }
}

export function loadWritingQuestionImportConfig(
  env: NodeJS.ProcessEnv,
  options: LoadWritingQuestionImportConfigOptions = {},
): WritingQuestionImportConfig {
  const mongoUri = env.MONGODB_URI?.trim()

  if (!mongoUri) {
    throw new WritingQuestionImportConfigError('Missing MONGODB_URI')
  }

  return {
    appName: defaultMongoAppName,
    collectionName:
      options.collectionName?.trim() || defaultWritingQuestionsCollectionName,
    dbName:
      env.MONGODB_DB_NAME?.trim() || extractDatabaseName(mongoUri) || defaultMongoDbName,
    mongoUri,
    serverSelectionTimeoutMs: defaultMongoServerSelectionTimeoutMs,
  }
}

function extractDatabaseName(mongoUri: string): string | undefined {
  try {
    const parsed = new URL(mongoUri)
    const dbName = decodeURIComponent(parsed.pathname.replace(/^\//, '')).trim()
    return dbName || undefined
  } catch {
    throw new WritingQuestionImportConfigError('Invalid MONGODB_URI')
  }
}
