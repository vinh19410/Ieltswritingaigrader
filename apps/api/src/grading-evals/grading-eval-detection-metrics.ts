import { TASK2_TR_ERROR_TYPES } from '@writebuddy/contracts'
import { TASK1_ERROR_TAXONOMY } from '../ielts-writing-framework/task1-error-taxonomy'
import type { GradingEvalCase, GradingEvalOutputRow } from './grading-eval-contracts'

export interface PlantedFlawCaseRecall {
  caseId: string
  expectedTags: string[]
  detectedTags: string[]
  recall: number | null
}

export interface PlantedFlawDetectionSummary {
  /** Cases whose expectedIssueTags contain at least one taxonomy-vocabulary tag. */
  measuredCaseCount: number
  /** Per-tag recall aggregated over measured cases (null when nothing measured). */
  aggregateRecall: number | null
  perCase: PlantedFlawCaseRecall[]
  /** Tags seen on cases that are NOT taxonomy codes — reported, never silently dropped. */
  excludedNonTaxonomyTags: string[]
  /** FP-guard violations: critical/major taskResponse errors on guard cases with no expected tags. */
  fabricatedTaskResponseErrors: Array<{ caseId: string; errorType: string; severity: string }>
  /** Precision-weighted pass: aggregate recall >= threshold AND zero FP-guard violations. */
  pass: boolean
}

const DEFAULT_RECALL_THRESHOLD = 0.9

/** Untagged cases count as FP guards only from this gold band upwards. */
const FP_GUARD_MIN_TASK_BAND = 7

const TAXONOMY_VOCABULARY = new Set<string>([
  ...TASK1_ERROR_TAXONOMY.map((entry) => entry.code),
  ...TASK2_TR_ERROR_TYPES,
])

function detectErrorTypes(row: GradingEvalOutputRow): Set<string> {
  const detected = new Set<string>()
  for (const category of row.parsedOutput?.errors ?? []) {
    for (const example of category.examples) {
      if (typeof example.errorType === 'string' && example.errorType.trim()) {
        detected.add(example.errorType.trim())
      }
    }
  }
  return detected
}

/**
 * Planted-flaw detection metric for grading evals.
 *
 * Per case with expectedIssueTags, recall = |expected ∩ detected| / |expected|,
 * where detected is the set of errorType codes the model emitted across the
 * case's rows. ONLY taxonomy-vocabulary tags (Task 1 codes + Task 2 TR codes)
 * are aggregated; legacy kebab-case tags on older fixture files are collected
 * into excludedNonTaxonomyTags and reported explicitly so nothing is silently
 * dropped from the metric.
 *
 * Precision guard: cases with EMPTY expectedIssueTags AND gold task band >= 7
 * are false-positive guards — any critical or major taskResponse error detected
 * on them counts as a fabricated error (strict grading is EXPECTED to raise
 * such errors on low-band essays, so those never count as fabrication).
 * pass = aggregateRecall >= threshold AND zero fabricated errors (the
 * two-sided "precision-weighted" definition).
 */
export function computePlantedFlawDetectionSummary(
  cases: GradingEvalCase[],
  rows: GradingEvalOutputRow[],
  recallThreshold: number = DEFAULT_RECALL_THRESHOLD,
): PlantedFlawDetectionSummary {
  const rowsByCaseId = new Map<string, GradingEvalOutputRow[]>()
  for (const row of rows) {
    const bucket = rowsByCaseId.get(row.metadata.caseId)
    if (bucket) {
      bucket.push(row)
    } else {
      rowsByCaseId.set(row.metadata.caseId, [row])
    }
  }

  const excluded = new Set<string>()
  const fabricated: PlantedFlawDetectionSummary['fabricatedTaskResponseErrors'] = []
  const perCase: PlantedFlawCaseRecall[] = []
  let recallSum = 0
  let measuredCount = 0

  for (const evalCase of cases) {
    if (!evalCase.expectedIssueTags || evalCase.expectedIssueTags.length === 0) {
      // FP guard cases are the untaged high-band essays: a genuine critical or
      // major taskResponse error on a gold TR/TA 7+ case signals a fabricated
      // flaw. Low-band cases without tags are NOT guards — strict grading is
      // expected to raise critical/major taskResponse errors there, so counting
      // them would systematically false-fail the precision gate.
      if ((evalCase.target.taskResponse ?? 0) < FP_GUARD_MIN_TASK_BAND) continue
      for (const row of rowsByCaseId.get(evalCase.id) ?? []) {
        for (const category of row.parsedOutput?.errors ?? []) {
          for (const example of category.examples) {
            if (
              example.criterion === 'taskResponse' &&
              (example.severity === 'critical' || example.severity === 'major')
            ) {
              fabricated.push({
                caseId: evalCase.id,
                errorType: example.errorType ?? '<missing errorType>',
                severity: example.severity ?? '<missing severity>',
              })
            }
          }
        }
      }
      continue
    }

    const vocabularyTags = evalCase.expectedIssueTags.filter((tag) => TAXONOMY_VOCABULARY.has(tag))
    for (const tag of evalCase.expectedIssueTags) {
      if (!TAXONOMY_VOCABULARY.has(tag)) excluded.add(tag)
    }
    if (vocabularyTags.length === 0) continue

    const detected = new Set<string>()
    for (const row of rowsByCaseId.get(evalCase.id) ?? []) {
      for (const tag of detectErrorTypes(row)) detected.add(tag)
    }
    const detectedExpected = vocabularyTags.filter((tag) => detected.has(tag))
    const recall = detectedExpected.length / vocabularyTags.length
    perCase.push({
      caseId: evalCase.id,
      expectedTags: vocabularyTags,
      detectedTags: detectedExpected,
      recall,
    })
    recallSum += recall
    measuredCount += 1
  }

  const aggregateRecall = measuredCount === 0 ? null : recallSum / measuredCount
  return {
    measuredCaseCount: measuredCount,
    aggregateRecall,
    perCase,
    excludedNonTaxonomyTags: [...excluded].sort(),
    fabricatedTaskResponseErrors: fabricated,
    pass:
      aggregateRecall !== null && aggregateRecall >= recallThreshold && fabricated.length === 0,
  }
}

export { TAXONOMY_VOCABULARY }
