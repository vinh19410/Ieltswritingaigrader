import type { GeneratedGradingResponse } from './grading-contracts.js'

/**
 * Normalize text for comparison: NFKC + trim + collapse whitespace + lowercase.
 * Used to compare text vs correction in error enforcement.
 */
function normalizeForComparison(text: string): string {
  return text
    .normalize('NFKC')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
}

/**
 * Validate generated grading response for rewrite + guidance requirements.
 * Enforces only for task1 critical/major errors.
 * For task2, no-op (always passes).
 *
 * Throws if validation fails; message includes the offending error span and reason.
 */
export function validateGeneratedGradingResponse(
  response: unknown,
  task: 'task1' | 'task2',
): void {
  // Task 2 has no enforcement
  if (task !== 'task1') {
    return
  }

  // Cast to GeneratedGradingResponse — type is already validated by schema
  const typed = response as GeneratedGradingResponse

  // Iterate all errors and examples
  for (const error of typed.errors) {
    for (const example of error.examples) {
      const severity = example.severity

      // Only enforce critical and major
      if (severity !== 'critical' && severity !== 'major') {
        continue
      }

      // Rule 1: correction must differ from text (after normalization)
      const normalizedText = normalizeForComparison(example.text)
      const normalizedCorrection = normalizeForComparison(example.correction)

      if (normalizedText === normalizedCorrection) {
        throw new Error(
          `Rewrite required: error span "${example.text}" has identical correction after normalization.`,
        )
      }

      // Rule 2: explanation must be non-empty (after trim)
      const trimmedExplanation = example.explanation.trim()
      if (!trimmedExplanation) {
        throw new Error(
          `Guidance required: error span "${example.text}" has empty or whitespace-only explanation.`,
        )
      }
    }
  }
}
