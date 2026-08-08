import type { WritingQuestionImportIssue } from './writing-question-import-schema'

// Thrown by the schema-drift guard (`maxInvalidRate`) before any dedupe or
// upsert happens, so a broken source mapping never writes junk drafts.
export class WritingQuestionImportGuardError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'WritingQuestionImportGuardError'
  }
}

// Abort before any dedupe/upsert when invalid/read exceeds `maxInvalidRate`
// (schema-drift guard). No-op when `maxInvalidRate` is unset or there were
// no raw records to evaluate a rate against — callers that treat "0 records"
// as its own failure should check that separately before calling in.
export function guardInvalidRate(
  rawRecordsCount: number,
  invalidCount: number,
  maxInvalidRate: number | undefined,
): void {
  if (maxInvalidRate === undefined || rawRecordsCount === 0) {
    return
  }

  const invalidRate = invalidCount / rawRecordsCount

  if (invalidRate > maxInvalidRate) {
    throw new WritingQuestionImportGuardError(
      `Invalid rate ${invalidCount}/${rawRecordsCount} (${(invalidRate * 100).toFixed(1)}%) ` +
        `exceeds maxInvalidRate=${(maxInvalidRate * 100).toFixed(0)}%; aborting before upsert (schema-drift guard).`,
    )
  }
}
