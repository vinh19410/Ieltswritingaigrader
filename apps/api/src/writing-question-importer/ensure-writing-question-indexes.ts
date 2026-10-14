import type { Collection } from 'mongodb'
import type { WritingQuestionDocument } from './build-writing-question-document'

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

  // Supports the admin question directory's default status filter + sort.
  await collection.createIndex(
    { status: 1, createdAt: -1 },
    {
      name: 'writing_questions_status_created_at',
    },
  )

  // Backs the public /questions list: equality on status + task feeding a
  // createdAt desc / _id desc sort, so paging avoids a blocking in-memory sort
  // over docs that carry cached learning content. The no-task query variant
  // still falls back to writing_questions_status_created_at plus an in-memory
  // tie sort; every current web caller passes task.
  await collection.createIndex(
    { status: 1, task: 1, createdAt: -1, _id: -1 },
    {
      name: 'writing_questions_status_task_created_at',
    },
  )

  // Non-unique: supports the crawl orphan-candidate report, which looks up
  // published questions by sourceUrl to detect source-content drift. Not
  // unique because multiple drafts/statuses can legitimately share a
  // sourceUrl (e.g. superseded re-crawls before an admin archives the old one).
  await collection.createIndex(
    { sourceUrl: 1 },
    {
      name: 'writing_questions_source_url',
    },
  )
}
