import {
  normalizedWritingQuestionRecordSchema,
  type NormalizedWritingQuestionRecord,
  type RawWritingQuestionImportRecord,
  type WritingQuestionImportIssue,
  type WritingQuestionTask,
} from './writing-question-import-schema'

export class WritingQuestionRecordValidationError extends Error {
  readonly issues: WritingQuestionImportIssue[]

  constructor(issues: WritingQuestionImportIssue[]) {
    super('Invalid writing question record')
    this.name = 'WritingQuestionRecordValidationError'
    this.issues = issues
  }
}

export function normalizeWritingQuestionRecord(
  raw: RawWritingQuestionImportRecord,
  sourceName: string,
): NormalizedWritingQuestionRecord {
  const record = {
    difficulty: normalizeOptionalString(pickString(raw, ['difficulty', 'level'])),
    imageUrl: normalizeOptionalString(
      pickString(raw, ['imageUrl', 'image_url', 'image']),
    ),
    prompt: normalizeRequiredString(
      pickString(raw, ['prompt', 'question', 'questionText', 'description']),
      'prompt',
    ),
    rawPayload: raw,
    sampleAnswer: normalizeOptionalString(
      pickString(raw, ['sampleAnswer', 'sample_answer', 'answer']),
    ),
    sourceImageUrl: normalizeOptionalString(
      pickString(raw, ['sourceImageUrl', 'source_image_url']),
    ),
    sourceName: normalizeRequiredString(sourceName, 'sourceName'),
    sourceUrl: normalizeOptionalString(
      pickString(raw, ['sourceUrl', 'source_url', 'url']),
    ),
    status: 'draft' as const,
    tags: normalizeTags(raw.tags),
    task: normalizeTask(pickString(raw, ['task', 'taskType', 'writingTask'])),
    title: normalizeRequiredString(
      pickString(raw, ['title', 'name', 'heading']),
      'title',
    ),
    type: normalizeRequiredString(
      pickString(raw, ['type', 'questionType', 'category']),
      'type',
    ),
  }

  const parsed = normalizedWritingQuestionRecordSchema.safeParse(record)

  if (!parsed.success) {
    throw new WritingQuestionRecordValidationError(
      parsed.error.issues.map((issue) => ({
        message: issue.message,
        path: issue.path.join('.') || '<root>',
      })),
    )
  }

  return parsed.data
}

function pickString(
  raw: RawWritingQuestionImportRecord,
  keys: string[],
): string | undefined {
  for (const key of keys) {
    const value = raw[key]

    if (typeof value === 'string') {
      return value
    }
  }

  return undefined
}

function normalizeRequiredString(
  value: string | undefined,
  fieldName: string,
): string {
  const normalized = normalizeOptionalString(value)

  if (!normalized) {
    throw new WritingQuestionRecordValidationError([
      {
        message: 'Required field is missing or empty',
        path: fieldName,
      },
    ])
  }

  return normalized
}

function normalizeOptionalString(value: string | undefined): string | undefined {
  const normalized = value?.replace(/\r\n?/g, '\n').trim()
  return normalized || undefined
}

function normalizeTask(value: string | undefined): WritingQuestionTask {
  const normalized = value?.toLowerCase().replace(/[^a-z0-9]/g, '')

  if (normalized === 'task1' || normalized === 'writingtask1' || normalized === '1') {
    return 'task1'
  }

  if (normalized === 'task2' || normalized === 'writingtask2' || normalized === '2') {
    return 'task2'
  }

  throw new WritingQuestionRecordValidationError([
    {
      message: 'Task must be task1 or task2',
      path: 'task',
    },
  ])
}

function normalizeTags(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return []
  }

  return value
    .filter((tag): tag is string => typeof tag === 'string')
    .map((tag) => tag.trim())
    .filter(Boolean)
}
