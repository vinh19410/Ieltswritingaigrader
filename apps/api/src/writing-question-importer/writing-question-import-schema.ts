import { z } from 'zod'

export const defaultWritingQuestionsCollectionName = 'writing_questions'
export const defaultMongoDbName = 'ielts_writing_ai_grader'
export const defaultMongoAppName = 'ielts-writing-question-importer'
export const defaultMongoServerSelectionTimeoutMs = 10_000

export const writingQuestionTaskSchema = z.enum(['task1', 'task2'])
export const writingQuestionStatusSchema = z.literal('draft')

export const rawWritingQuestionImportRecordSchema = z.record(
  z.string(),
  z.unknown(),
)

export const rawWritingQuestionImportFileSchema = z.union([
  z.array(rawWritingQuestionImportRecordSchema),
  z.object({
    records: z.array(rawWritingQuestionImportRecordSchema),
  }),
])

export const normalizedWritingQuestionRecordSchema = z.object({
  difficulty: z.string().optional(),
  imageUrl: z.string().optional(),
  prompt: z.string().min(1),
  rawPayload: rawWritingQuestionImportRecordSchema,
  sampleAnswer: z.string().optional(),
  sourceImageUrl: z.string().optional(),
  sourceName: z.string().min(1),
  sourceUrl: z.string().optional(),
  status: writingQuestionStatusSchema,
  tags: z.array(z.string()),
  task: writingQuestionTaskSchema,
  title: z.string().min(1),
  type: z.string().min(1),
})

export const hashedWritingQuestionRecordSchema =
  normalizedWritingQuestionRecordSchema.extend({
    contentHash: z.string().min(1),
  })

export type RawWritingQuestionImportRecord = z.infer<
  typeof rawWritingQuestionImportRecordSchema
>

export type RawWritingQuestionImportFile = z.infer<
  typeof rawWritingQuestionImportFileSchema
>

export type WritingQuestionTask = z.infer<typeof writingQuestionTaskSchema>

export type NormalizedWritingQuestionRecord = z.infer<
  typeof normalizedWritingQuestionRecordSchema
>

export type HashedWritingQuestionRecord = z.infer<
  typeof hashedWritingQuestionRecordSchema
>

export interface WritingQuestionImportIssue {
  index?: number
  message: string
  path: string
}

export interface ParsedWritingQuestionImportFile {
  issues: WritingQuestionImportIssue[]
  records: RawWritingQuestionImportRecord[]
}

export interface WritingQuestionImportConfig {
  appName: string
  collectionName: string
  dbName: string
  mongoUri: string
  serverSelectionTimeoutMs: number
}

export interface WritingQuestionImportSummary {
  duplicateInFile: number
  inserted: number
  invalid: number
  mode: 'apply' | 'dry-run'
  read: number
  skipped: number
  updated: number
  valid: number
  wouldInsert: number
  wouldUpdate: number
}
