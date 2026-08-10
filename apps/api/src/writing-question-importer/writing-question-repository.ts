import type { BulkWriteResult, Collection, MongoClient } from 'mongodb'
import {
  buildWritingQuestionDocument,
  type WritingQuestionDocument,
} from './build-writing-question-document'
import { ensureWritingQuestionIndexes } from './ensure-writing-question-indexes'
import type {
  HashedWritingQuestionRecord,
  WritingQuestionImportConfig,
} from './writing-question-import-schema'

export interface WritingQuestionUpsertResult {
  inserted: number
  updated: number
}

export interface WritingQuestionRepositoryPort {
  ensureIndexes(): Promise<void>
  findExistingContentHashes(contentHashes: string[]): Promise<Set<string>>
  upsertWritingQuestions(
    records: HashedWritingQuestionRecord[],
  ): Promise<WritingQuestionUpsertResult>
}

export function createWritingQuestionRepository(
  client: MongoClient,
  config: WritingQuestionImportConfig,
): WritingQuestionRepositoryPort {
  const collection = client
    .db(config.dbName)
    .collection<WritingQuestionDocument>(config.collectionName)

  return createWritingQuestionRepositoryFromCollection(collection)
}

export function createWritingQuestionRepositoryFromCollection(
  collection: Collection<WritingQuestionDocument>,
): WritingQuestionRepositoryPort {
  return {
    ensureIndexes: () => ensureWritingQuestionIndexes(collection),
    findExistingContentHashes: async (contentHashes) => {
      if (contentHashes.length === 0) {
        return new Set()
      }

      const docs = await collection
        .find(
          { contentHash: { $in: contentHashes } },
          { projection: { _id: 0, contentHash: 1 } },
        )
        .toArray()

      return new Set(docs.map((doc) => doc.contentHash))
    },
    upsertWritingQuestions: async (records) => {
      if (records.length === 0) {
        return {
          inserted: 0,
          updated: 0,
        }
      }

      const now = new Date()
      const result = await collection.bulkWrite(
        records.map((record) => {
          const document = buildWritingQuestionDocument(record, now)
          const { createdAt, contentHash, status, ...setFields } = document

          // Omit (not just leave `undefined`) sourceImageUrl from $set when
          // the record doesn't have one. The Mongo driver serializes an
          // `undefined` property value as BSON null by default, which would
          // wipe a previously migrated record's sourceImageUrl/R2 state back
          // to YouPass during a transient per-record image-pipeline failure.
          // Scoped to this one field only — no global ignoreUndefined.
          if (setFields.sourceImageUrl === undefined) {
            delete setFields.sourceImageUrl
          }

          return {
            updateOne: {
              filter: { contentHash },
              update: {
                $set: setFields,
                $setOnInsert: {
                  contentHash,
                  createdAt,
                  status,
                },
              },
              upsert: true,
            },
          }
        }),
        { ordered: false },
      )

      return mapBulkWriteResult(result)
    },
  }
}

function mapBulkWriteResult(result: BulkWriteResult): WritingQuestionUpsertResult {
  return {
    inserted: result.upsertedCount,
    updated: result.matchedCount,
  }
}
