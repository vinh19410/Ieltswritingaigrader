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
 * Validate generated grading response for Task 1 error tagging + rewrite rules.
 *
 * Call AFTER taxonomy derivation so missing severity can be filled from a known
 * errorType. Task 2 is a no-op.
 *
 * Task 1 rules:
 * - every example must include non-empty errorType
 * - every example must have severity (taxonomy fill or model-provided)
 * - critical/major must rewrite the span and include non-empty explanation
 *
 * Task 2 rules:
 * - must include at least one logicAnalysis entry (the logic-chain table)
 * - must include at least one sentenceCorrection (the sentence rewrite table)
 * These two blocks are the human-examiner feedback the app previously lacked; a
 * Task 2 reply that omits them is treated as unusable so the retry loop spends
 * another attempt rather than serving thin feedback. The schema keeps both fields
 * optional so Task 1 is never forced to emit them.
 *
 * Throws if validation fails; message includes the offending error span and reason.
 */
export function validateGeneratedGradingResponse(
  response: unknown,
  task: 'task1' | 'task2',
): void {
  const typed = response as GeneratedGradingResponse

  if (task === 'task2') {
    if (!Array.isArray(typed.logicAnalysis) || typed.logicAnalysis.length === 0) {
      throw new Error(
        'logicAnalysis required: Task 2 grading must include at least one logic-chain analysis entry.',
      )
    }
    if (!Array.isArray(typed.sentenceCorrections) || typed.sentenceCorrections.length === 0) {
      throw new Error(
        'sentenceCorrections required: Task 2 grading must include at least one sentence-level correction.',
      )
    }
    return
  }

  // Iterate all errors and examples
  for (const error of typed.errors) {
    for (const example of error.examples) {
      const errorType =
        typeof example.errorType === 'string' ? example.errorType.trim() : ''
      if (!errorType) {
        throw new Error(
          `errorType required: error span "${example.text}" is missing a Task 1 taxonomy errorType.`,
        )
      }

      const severity = example.severity
      if (severity === undefined) {
        throw new Error(
          `severity required: error span "${example.text}" has errorType "${errorType}" but no severity after taxonomy fill (unknown type or omitted severity).`,
        )
      }

      // Only enforce rewrite/guidance for critical and major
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
