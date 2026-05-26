import type { Hono } from 'hono'
import { MongoClient } from 'mongodb'
import type { WritingQuestionResponse } from '@ielts-writing-ai-grader/contracts'
import {
  loadWritingQuestionImportEnvFiles,
  loadWritingQuestionImportConfig,
} from '../writing-question-importer/load-writing-question-import-config.js'

const ALLOWED_TASKS = ['task1', 'task2'] as const
const MAX_LIMIT = 50
const DEFAULT_LIMIT = 20

let cachedClient: MongoClient | null = null

function getMongoClient(): MongoClient {
  if (cachedClient) return cachedClient

  loadWritingQuestionImportEnvFiles()
  const config = loadWritingQuestionImportConfig(process.env)

  cachedClient = new MongoClient(config.mongoUri, {
    appName: 'ielts-writing-questions-api',
    serverSelectionTimeoutMS: config.serverSelectionTimeoutMs,
  })

  return cachedClient
}

interface WritingQuestionDoc {
  _id: unknown
  task: string
  type: string
  title: string
  prompt: string
  imageUrl?: string
  sourceUrl?: string
  tags: string[]
}

function mapDocToResponse(doc: WritingQuestionDoc): WritingQuestionResponse {
  return {
    id: String(doc._id),
    task: doc.task as 'task1' | 'task2',
    type: doc.type,
    title: doc.title,
    prompt: doc.prompt,
    ...(doc.imageUrl && { imageUrl: doc.imageUrl }),
    ...(doc.sourceUrl && { sourceUrl: doc.sourceUrl }),
    tags: doc.tags ?? [],
  }
}

export function registerWritingQuestionsRoute(app: Hono): void {
  app.get('/writing-questions', async (c) => {
    const taskParam = c.req.query('task')
    const typeParam = c.req.query('type')
    const limitParam = c.req.query('limit')
    const offsetParam = c.req.query('offset')

    const limit = Math.min(
      Math.max(1, Number(limitParam) || DEFAULT_LIMIT),
      MAX_LIMIT,
    )
    const offset = Math.max(0, Number(offsetParam) || 0)

    const filter: Record<string, string> = {}

    if (taskParam && ALLOWED_TASKS.includes(taskParam as typeof ALLOWED_TASKS[number])) {
      filter.task = taskParam
    }

    if (typeParam) {
      filter.type = typeParam
    }

    try {
      const client = getMongoClient()
      await client.connect()

      const db = client.db()
      const collection = db.collection('writing_questions')

      const projection = {
        _id: 1,
        task: 1,
        type: 1,
        title: 1,
        prompt: 1,
        imageUrl: 1,
        sourceUrl: 1,
        tags: 1,
      }

      const [docs, total] = await Promise.all([
        collection
          .find(filter, { projection })
          .skip(offset)
          .limit(limit)
          .toArray(),
        collection.countDocuments(filter),
      ])

      const items = docs.map((doc) => mapDocToResponse(doc as unknown as WritingQuestionDoc))

      return c.json({ items, total })
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'MongoDB connection failed'
      console.error('[writing-questions] MongoDB error:', message)
      return c.json({ error: 'Service temporarily unavailable' }, 503)
    }
  })
}
