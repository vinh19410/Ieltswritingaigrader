import type {
  HashedWritingQuestionRecord,
  RawWritingQuestionImportRecord,
  WritingQuestionTask,
} from './writing-question-import-schema'

export interface WritingQuestionDocument {
  contentHash: string
  createdAt: Date
  difficulty?: string
  imageUrl?: string
  importedAt: Date
  prompt: string
  rawPayload: RawWritingQuestionImportRecord
  sampleAnswer?: string
  sourceImageUrl?: string
  sourceName: string
  sourceUrl?: string
  status: 'draft'
  tags: string[]
  task: WritingQuestionTask
  title: string
  type: string
  updatedAt: Date
}

export function buildWritingQuestionDocument(
  record: HashedWritingQuestionRecord,
  now = new Date(),
): WritingQuestionDocument {
  return {
    contentHash: record.contentHash,
    createdAt: now,
    difficulty: record.difficulty,
    imageUrl: record.imageUrl,
    importedAt: now,
    prompt: record.prompt,
    rawPayload: record.rawPayload,
    sampleAnswer: record.sampleAnswer,
    sourceImageUrl: record.sourceImageUrl,
    sourceName: record.sourceName,
    sourceUrl: record.sourceUrl,
    status: 'draft',
    tags: record.tags,
    task: record.task,
    title: record.title,
    type: record.type,
    updatedAt: now,
  }
}
