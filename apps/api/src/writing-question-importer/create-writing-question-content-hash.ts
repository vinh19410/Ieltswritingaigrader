import { createHash } from 'node:crypto'
import type { NormalizedWritingQuestionRecord } from './writing-question-import-schema.js'

export function createWritingQuestionContentHash(
  record: NormalizedWritingQuestionRecord,
): string {
  const hashInput = {
    imageUrl: normalizeHashText(record.imageUrl),
    prompt: normalizeHashText(record.prompt),
    sourceUrl: normalizeHashText(record.sourceUrl),
    task: record.task,
    title: normalizeHashText(record.title),
    type: normalizeHashText(record.type),
  }

  return createHash('sha256').update(JSON.stringify(hashInput)).digest('hex')
}

function normalizeHashText(value: string | undefined): string {
  return value?.replace(/\s+/g, ' ').trim() ?? ''
}
