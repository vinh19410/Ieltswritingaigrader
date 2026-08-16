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
 * Task 2 Task Response error taxonomy codes, as enforced on the generation
 * write path. Contracts owns the membership list so the enforcement layer
 * never imports app code; the richer taxonomy entries (labels, anchors,
 * default severities) live in the app's task2-tr-error-taxonomy module and
 * must stay in sync with this list (guarded by a sync test there).
 * OTHER_TR is the escape hatch: it must exist so a genuine taskResponse flaw
 * is never force-fitted into a wrong code or relabelled to another criterion
 * to dodge enforcement.
 */
export const TASK2_TR_ERROR_TYPES: readonly string[] = [
  'PARTIAL_ADDRESS',
  'QUESTION_TYPE_MISMATCH',
  'POSITION_UNCLEAR',
  'UNDERDEVELOPED_IDEA',
  'UNSUPPORTED_CLAIM',
  'IRRELEVANT_CONTENT',
  'OVERGENERALIZATION',
  'OTHER_TR',
] as const

const TASK2_TR_ERROR_TYPE_SET = new Set(TASK2_TR_ERROR_TYPES)

/**
 * Validate generated grading response for Task 1 error tagging + rewrite rules.
 *
 * Call AFTER taxonomy derivation so missing severity can be filled from a known
 * errorType.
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
 * - TR-only structured error rules: every error example whose criterion is
 * "taskResponse" must carry an errorType from TASK2_TR_ERROR_TYPES plus a
 * severity, and critical/major must rewrite the span with a non-empty
 * explanation. Errors filed under other criteria stay free-text on purpose —
 * only the criterion with a taxonomy is structured.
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
    for (const error of typed.errors) {
      for (const example of error.examples) {
        if (example.criterion !== 'taskResponse') continue
        const errorType =
          typeof example.errorType === 'string' ? example.errorType.trim() : ''
        if (!errorType) {
          throw new Error(
            `errorType required: error span "${example.text}" is missing a Task 2 taskResponse taxonomy errorType.`,
          )
        }
        if (!TASK2_TR_ERROR_TYPE_SET.has(errorType)) {
          throw new Error(
            `unknown errorType: error span "${example.text}" carries errorType "${errorType}" which is not in the Task 2 taskResponse taxonomy.`,
          )
        }
        if (example.severity === undefined) {
          throw new Error(
            `severity required: error span "${example.text}" has errorType "${errorType}" but no severity after taxonomy fill (unknown type or omitted severity).`,
          )
        }
        if (example.severity !== 'critical' && example.severity !== 'major') {
          continue
        }
        enforceCriticalMajorRewrite(example)
      }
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

      enforceCriticalMajorRewrite(example)
    }
  }
}

/**
 * Shared critical/major rewrite rules: the correction must genuinely rewrite
 * the quoted span and the explanation must carry non-empty guidance.
 */
function enforceCriticalMajorRewrite(example: {
  text: string
  correction: string
  explanation: string
}): void {
  const normalizedText = normalizeForComparison(example.text)
  const normalizedCorrection = normalizeForComparison(example.correction)

  if (normalizedText === normalizedCorrection) {
    throw new Error(
      `Rewrite required: error span "${example.text}" has identical correction after normalization.`,
    )
  }

  const trimmedExplanation = example.explanation.trim()
  if (!trimmedExplanation) {
    throw new Error(
      `Guidance required: error span "${example.text}" has empty or whitespace-only explanation.`,
    )
  }
}
