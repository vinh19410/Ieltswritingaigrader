import {
  validateGeneratedGradingResponse,
  type GeneratedGradingResponse,
} from '@writebuddy/contracts'
import { applyErrorCriterionDerivation } from '../grading/grading-error-normalization'
import { stripNonConformingTask2TaskResponseErrors } from '../grading/grading-response-validation'
import type { GradingEvalCase, GradingEvalOutputRow } from './grading-eval-contracts'

export interface ShadowEnforcementTaskSummary {
  rowsChecked: number
  rowsRejected: number
  rowsDegraded: number
  strippedExampleCount: number
  rejectionReasons: Record<string, number>
}

export interface ShadowEnforcementSummary {
  task1: ShadowEnforcementTaskSummary
  task2: ShadowEnforcementTaskSummary
  /** Fraction of checked rows the production write path would reject outright. */
  wouldBeRejectionRate: number
  /** Fraction of checked rows only the final-attempt degrade strip would salvage. */
  degradationStripRate: number
}

function emptyTaskSummary(): ShadowEnforcementTaskSummary {
  return {
    rowsChecked: 0,
    rowsRejected: 0,
    rowsDegraded: 0,
    strippedExampleCount: 0,
    rejectionReasons: {},
  }
}

function recordReason(summary: ShadowEnforcementTaskSummary, reason: string): void {
  const normalized = reason.replace(/error span "[^"]*"/u, 'error span "…"')
  summary.rejectionReasons[normalized] = (summary.rejectionReasons[normalized] ?? 0) + 1
}

/**
 * Measure structured-enforcement compliance of eval output WITHOUT changing the
 * eval runner (the runner only schema-validates model output; it never runs the
 * production write-path enforcement, so rejection rates read from runs alone
 * are meaningless). For every successfully parsed row this replays the exact
 * production path — per-task taxonomy derivation, then
 * validateGeneratedGradingResponse — and additionally replays the Task 2
 * final-attempt degrade strip, recording:
 * - rows the write path would REJECT (the retryable path),
 * - rows the final attempt would DEGRADE instead (taskResponse examples
 *   stripped) and how many examples the strip removes,
 * - short normalized rejection reasons for triage.
 */
export function computeShadowEnforcementSummary(
  rows: GradingEvalOutputRow[],
  cases: GradingEvalCase[],
): ShadowEnforcementSummary {
  const taskByCaseId = new Map(cases.map((evalCase) => [evalCase.id, evalCase.task]))
  const summary: ShadowEnforcementSummary = {
    task1: emptyTaskSummary(),
    task2: emptyTaskSummary(),
    wouldBeRejectionRate: 0,
    degradationStripRate: 0,
  }

  for (const row of rows) {
    if (!row.parsedOutput) continue
    const taskKey = taskByCaseId.get(row.metadata.caseId)
    if (taskKey !== 'task1' && taskKey !== 'task2') continue
    const task = summary[taskKey]
    task.rowsChecked += 1

    const derived: GeneratedGradingResponse = {
      ...row.parsedOutput,
      errors: applyErrorCriterionDerivation(row.parsedOutput.errors, taskKey),
    }

    let violated: string | null = null
    try {
      validateGeneratedGradingResponse(derived, taskKey)
    } catch (err) {
      violated = err instanceof Error ? err.message : String(err)
    }

    if (taskKey === 'task2') {
      const stripped = stripNonConformingTask2TaskResponseErrors(derived)
      if (stripped.droppedCount > 0) {
        // The final attempt strips first and only then validates, so a row whose
        // only violations are strippable taskResponse examples is salvaged.
        try {
          validateGeneratedGradingResponse(stripped.response, 'task2')
          task.rowsDegraded += 1
          task.strippedExampleCount += stripped.droppedCount
        } catch {
          // Even after the strip the row fails (e.g. missing logicAnalysis) —
          // the final attempt would still reject it.
        }
      }
    }

    if (violated !== null) {
      task.rowsRejected += 1
      recordReason(task, violated)
    }
  }

  const checked = summary.task1.rowsChecked + summary.task2.rowsChecked
  const rejected = summary.task1.rowsRejected + summary.task2.rowsRejected
  const degraded = summary.task1.rowsDegraded + summary.task2.rowsDegraded
  summary.wouldBeRejectionRate = checked === 0 ? 0 : rejected / checked
  summary.degradationStripRate = checked === 0 ? 0 : degraded / checked
  return summary
}
