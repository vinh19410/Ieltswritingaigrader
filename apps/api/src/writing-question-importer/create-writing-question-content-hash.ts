import { createHash } from 'node:crypto'
import type { NormalizedWritingQuestionRecord } from './writing-question-import-schema'

export function createWritingQuestionContentHash(
  record: NormalizedWritingQuestionRecord,
): string {
  // Hash on the ORIGINAL YouPass source URL when known, not the R2 URL it
  // gets rewritten to — keeps contentHash stable across the watermark/R2
  // migration so re-crawling a record already on R2 upserts (matches the
  // existing draft) instead of inserting a duplicate. Records that never had
  // a sourceImageUrl (pre-feature, or non-YouPass sources) fall back to
  // imageUrl, identical to the pre-feature hash.
  const hashInput = {
    imageUrl: normalizeHashText(record.sourceImageUrl ?? record.imageUrl),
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
