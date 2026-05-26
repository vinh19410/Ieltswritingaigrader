import {
  connectMongoDbClient,
  createMongoDbClient,
} from './create-mongodb-client.js'
import { createWritingQuestionContentHash } from './create-writing-question-content-hash.js'
import { normalizeWritingQuestionRecord, WritingQuestionRecordValidationError } from './normalize-writing-question-record.js'
import { parseWritingQuestionImportFile } from './parse-writing-question-import-file.js'
import { createWritingQuestionRepository, type WritingQuestionRepositoryPort } from './writing-question-repository.js'
import type {
  HashedWritingQuestionRecord,
  WritingQuestionImportConfig,
  WritingQuestionImportIssue,
  WritingQuestionImportSummary,
} from './writing-question-import-schema.js'

export interface RunWritingQuestionImportOptions {
  apply: boolean
  config: WritingQuestionImportConfig
  inputPath: string
  repository?: WritingQuestionRepositoryPort
  sourceName: string
}

export interface RunWritingQuestionImportResult {
  issues: WritingQuestionImportIssue[]
  summary: WritingQuestionImportSummary
}

export async function runWritingQuestionImport(
  options: RunWritingQuestionImportOptions,
): Promise<RunWritingQuestionImportResult> {
  const parsed = await parseWritingQuestionImportFile(options.inputPath)
  const issues = [...parsed.issues]
  const records = collectValidRecords(parsed.records, options.sourceName, issues)
  const { duplicateInFile, uniqueRecords } = removeDuplicateRecords(records)
  const repositoryContext = await getRepository(options)

  try {
    if (options.apply) {
      await repositoryContext.repository.ensureIndexes()
      const result = await repositoryContext.repository.upsertWritingQuestions(
        uniqueRecords,
      )

      return {
        issues,
        summary: createSummary({
          duplicateInFile,
          inserted: result.inserted,
          invalid: issues.length,
          mode: 'apply',
          read: parsed.records.length,
          updated: result.updated,
          valid: records.length,
        }),
      }
    }

    const existingHashes =
      await repositoryContext.repository.findExistingContentHashes(
        uniqueRecords.map((record) => record.contentHash),
      )

    return {
      issues,
      summary: createSummary({
        duplicateInFile,
        invalid: issues.length,
        mode: 'dry-run',
        read: parsed.records.length,
        valid: records.length,
        wouldInsert: uniqueRecords.length - existingHashes.size,
        wouldUpdate: existingHashes.size,
      }),
    }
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
