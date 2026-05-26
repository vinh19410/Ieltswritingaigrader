import type { Collection } from 'mongodb'
import type { WritingQuestionDocument } from './build-writing-question-document.js'

export async function ensureWritingQuestionIndexes(
  collection: Collection<WritingQuestionDocument>,
): Promise<void> {
  await collection.createIndex(
    { contentHash: 1 },
    {
      name: 'writing_questions_content_hash_unique',
      unique: true,
    },
  )

  await collection.createIndex(
    { task: 1, status: 1 },
    {
      name: 'writing_questions_task_status',
    },
  )
}
