import { readFile } from 'node:fs/promises'
import {
  rawWritingQuestionImportFileSchema,
  type ParsedWritingQuestionImportFile,
  type WritingQuestionImportIssue,
} from './writing-question-import-schema.js'

export class WritingQuestionImportFileError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'WritingQuestionImportFileError'
  }
}

export async function parseWritingQuestionImportFile(
  inputPath: string,
): Promise<ParsedWritingQuestionImportFile> {
  const fileContent = await readFile(inputPath, 'utf8').catch((error: unknown) => {
    throw new WritingQuestionImportFileError(
      `Unable to read input file: ${getErrorMessage(error)}`,
    )
  })

  const json = parseJson(fileContent)
  const parsed = rawWritingQuestionImportFileSchema.safeParse(json)

  if (!parsed.success) {
    return {
      issues: parsed.error.issues.map((issue): WritingQuestionImportIssue => {
        return {
          message: issue.message,
          path: issue.path.join('.') || '<root>',
        }
      }),
      records: [],
    }
  }

  return {
    issues: [],
    records: Array.isArray(parsed.data) ? parsed.data : parsed.data.records,
  }
}

function parseJson(fileContent: string): unknown {
  try {
    return JSON.parse(fileContent)
  } catch {
    throw new WritingQuestionImportFileError('Input file is not valid JSON')
  }
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'unknown error'
}
