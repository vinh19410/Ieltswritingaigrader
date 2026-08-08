import {
  connectMongoDbClient,
  createMongoDbClient,
} from './create-mongodb-client'
import { createWritingQuestionContentHash } from './create-writing-question-content-hash'
import { normalizeWritingQuestionRecord, WritingQuestionRecordValidationError } from './normalize-writing-question-record'
import { parseWritingQuestionImportFile } from './parse-writing-question-import-file'
import { createWritingQuestionRepository, type WritingQuestionRepositoryPort } from './writing-question-repository'
import { guardInvalidRate } from './writing-question-import-guard'
import type {
  HashedWritingQuestionRecord,
  WritingQuestionImportConfig,
  WritingQuestionImportIssue,
  WritingQuestionImportSummary,
} from './writing-question-import-schema'

export { WritingQuestionImportGuardError } from './writing-question-import-guard'

export interface RunWritingQuestionImportOptions {
  apply: boolean
  config: WritingQuestionImportConfig
  inputPath: string
  repository?: WritingQuestionRepositoryPort
  sourceName: string
}

export interface RunWritingQuestionImportRecordsOptions {
  apply: boolean
  /**
   * Abort before any dedupe/upsert when invalid/read exceeds this ratio
   * (schema-drift guard). Skipped when `rawRecords` is empty — callers that
   * treat "0 records" as its own failure should check that before calling in.
   */
  maxInvalidRate?: number
  rawRecords: Record<string, unknown>[]
  repository: WritingQuestionRepositoryPort
  seedIssues?: WritingQuestionImportIssue[]
  sourceName: string
}

export interface RunWritingQuestionImportResult {
  issues: WritingQuestionImportIssue[]
  records: HashedWritingQuestionRecord[]
  summary: WritingQuestionImportSummary
}

// Core pipeline: accepts raw records already in memory (no file I/O, no Mongo
// client lifecycle) so callers (scheduler) can feed crawler output directly.
// `records` on the result exposes deduped hashed records for orphan reports.
export async function runWritingQuestionImportRecords(
  options: RunWritingQuestionImportRecordsOptions,
): Promise<RunWritingQuestionImportResult> {
  const issues = [...(options.seedIssues ?? [])]
  const records = collectValidRecords(options.rawRecords, options.sourceName, issues)
  guardInvalidRate(options.rawRecords.length, issues.length, options.maxInvalidRate)
  const { duplicateInFile, uniqueRecords } = removeDuplicateRecords(records)

  if (options.apply) {
    await options.repository.ensureIndexes()
    const result = await options.repository.upsertWritingQuestions(uniqueRecords)

    return {
      issues,
      records: uniqueRecords,
      summary: createSummary({
        duplicateInFile,
        inserted: result.inserted,
        invalid: issues.length,
        mode: 'apply',
        read: options.rawRecords.length,
        updated: result.updated,
        valid: records.length,
      }),
    }
  }

  const existingHashes = await options.repository.findExistingContentHashes(
    uniqueRecords.map((record) => record.contentHash),
  )

  return {
    issues,
    records: uniqueRecords,
    summary: createSummary({
      duplicateInFile,
      invalid: issues.length,
      mode: 'dry-run',
      read: options.rawRecords.length,
      valid: records.length,
      wouldInsert: uniqueRecords.length - existingHashes.size,
      wouldUpdate: existingHashes.size,
    }),
  }
}

// File-based wrapper: parses the file, opens/closes a Mongo client, then
// delegates to the in-memory core above (preserves prior CLI behavior).
export async function runWritingQuestionImport(
  options: RunWritingQuestionImportOptions,
): Promise<RunWritingQuestionImportResult> {
  const parsed = await parseWritingQuestionImportFile(options.inputPath)
  const repositoryContext = await getRepository(options)

  try {
    return await runWritingQuestionImportRecords({
      apply: options.apply,
      rawRecords: parsed.records,
      repository: repositoryContext.repository,
      seedIssues: parsed.issues,
      sourceName: options.sourceName,
    })
  } finally {
    await repositoryContext.close()
  }
}

function collectValidRecords(
  rawRecords: Record<string, unknown>[],
  sourceName: string,
  issues: WritingQuestionImportIssue[],
): HashedWritingQuestionRecord[] {
  const records: HashedWritingQuestionRecord[] = []

  rawRecords.forEach((rawRecord, index) => {
    try {
      const normalized = normalizeWritingQuestionRecord(rawRecord, sourceName)
      records.push({
        ...normalized,
        contentHash: createWritingQuestionContentHash(normalized),
      })
    } catch (error) {
      if (error instanceof WritingQuestionRecordValidationError) {
        issues.push(
          ...error.issues.map((issue) => ({
            ...issue,
            index,
          })),
        )
        return
      }

      throw error
    }
  })

  return records
}

function removeDuplicateRecords(records: HashedWritingQuestionRecord[]): {
  duplicateInFile: number
  uniqueRecords: HashedWritingQuestionRecord[]
} {
  const seen = new Set<string>()
  const uniqueRecords: HashedWritingQuestionRecord[] = []
  let duplicateInFile = 0

  for (const record of records) {
    if (seen.has(record.contentHash)) {
      duplicateInFile += 1
      continue
    }

    seen.add(record.contentHash)
    uniqueRecords.push(record)
  }

  return {
    duplicateInFile,
    uniqueRecords,
  }
}

async function getRepository(options: RunWritingQuestionImportOptions): Promise<{
  close: () => Promise<void>
  repository: WritingQuestionRepositoryPort
}> {
  if (options.repository) {
    return {
      close: async () => undefined,
      repository: options.repository,
    }
  }

  const client = createMongoDbClient(options.config)
  await connectMongoDbClient(client)

  return {
    close: async () => {
      await client.close()
    },
    repository: createWritingQuestionRepository(client, options.config),
  }
}

function createSummary(
  partial: Partial<WritingQuestionImportSummary> &
    Pick<
      WritingQuestionImportSummary,
      'duplicateInFile' | 'invalid' | 'mode' | 'read' | 'valid'
    >,
): WritingQuestionImportSummary {
  return {
    duplicateInFile: partial.duplicateInFile,
    inserted: partial.inserted ?? 0,
    invalid: partial.invalid,
    mode: partial.mode,
    read: partial.read,
    skipped: partial.invalid + partial.duplicateInFile,
    updated: partial.updated ?? 0,
    valid: partial.valid,
    wouldInsert: partial.wouldInsert ?? 0,
    wouldUpdate: partial.wouldUpdate ?? 0,
  }
}
