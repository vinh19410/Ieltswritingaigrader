import { assertKnownGradingEvalModelPricing, estimateGradingEvalCost } from './grading-eval-cost'
import { computeQuoteAlignmentRate, countFeedbackItems, countVocabularyEnhancements, hasVocabularyEnhancements } from './grading-eval-feedback-metrics'
import { average, percentile, rate } from './grading-eval-statistics'
import type {
  GradingEvalCase,
  GradingEvalOutputRow,
  GradingEvalTarget,
} from './grading-eval-contracts'

export interface GradingEvalDetail {
  caseId: string
  coherenceCohesionAbsDelta: number
  costUsd: number | null
  criterionMae: number
  exactOverall: boolean
  grammaticalRangeAbsDelta: number
  hasVocabularyEnhancements: boolean
  lexicalResourceAbsDelta: number
  model: string
  overallAbsDelta: number
  quoteAlignmentRate: number | null
  repeatIndex: number
  schemaSuccess: boolean
  suggestionCount: number
  taskResponseAbsDelta: number
  target: GradingEvalTarget
  vocabularyEnhancementCount: number
  weaknessCount: number
  withinHalfOverall: boolean
}

export interface GradingEvalModelMetrics {
  averageCompletionTokens: number
  averageCostUsd: number | null
  averagePromptTokens: number
  averageTotalTokens: number
  averageVocabularyEnhancementCount: number | null
  caseCount: number
  costPer100EssaysUsd: number | null
  exactOverallRate: number
  lexicalResourceMae: number | null
  coherenceCohesionMae: number | null
  grammaticalRangeMae: number | null
  maxOverallSwing: number | null
  missingRunCount: number
  missingRunExamples: string[]
  model: string
  nonStopFinishRate: number
  overallMae: number | null
  parseFailureRate: number
  providerFailureRate: number
  p50LatencyMs: number | null
  p95LatencyMs: number | null
  quoteAlignmentRate: number | null
  requestCount: number
  schemaFailureRate: number
  successfulCount: number
  taskResponseMae: number | null
  vocabularyEnhancementPresenceRate: number
  withinHalfOverallRate: number
  rewritePresenceRate: number | null
  crossCriterionDuplicateRate: number | null
  severityStabilityScore: number | null
}

export interface ComputeGradingEvalMetricsOptions {
  allowUnknownCost: boolean
  cases: GradingEvalCase[]
  rows: GradingEvalOutputRow[]
}

export function computeGradingEvalMetrics(options: ComputeGradingEvalMetricsOptions): {
  details: GradingEvalDetail[]
  metrics: GradingEvalModelMetrics[]
} {
  const casesById = new Map(options.cases.map((evalCase) => [evalCase.id, evalCase]))
  validateModelPricing(options.rows, options.allowUnknownCost)
  const details = options.rows
    .map((row) => scoreRow(row, casesById, options.allowUnknownCost))
    .filter((detail): detail is GradingEvalDetail => detail !== null)
  const metrics = Array.from(groupRowsByModel(options.rows).entries())
    .map(([model, rows]) => aggregateModelMetrics(model, rows, details.filter((detail) => detail.model === model), casesById))

  return { details, metrics }
}

function scoreRow(
  row: GradingEvalOutputRow,
  casesById: Map<string, GradingEvalCase>,
  allowUnknownCost: boolean,
): GradingEvalDetail | null {
  const evalCase = casesById.get(row.metadata.caseId)
  if (!evalCase || !row.parsedOutput || !row.metadata.schemaSuccess) return null

  const output = row.parsedOutput
  const target = evalCase.target
  const criterionDeltas = [
    Math.abs(output.taskResponse.band - target.taskResponse),
    Math.abs(output.coherenceCohesion.band - target.coherenceCohesion),
    Math.abs(output.lexicalResource.band - target.lexicalResource),
    Math.abs(output.grammaticalRange.band - target.grammaticalRange),
  ]
  const overallAbsDelta = Math.abs(output.overallBand - target.overallBand)
  const quoteAlignmentRate = computeQuoteAlignmentRate(evalCase, row)
  const costUsd = estimateGradingEvalCost(
    row.metadata.model,
    row.metadata.promptTokens,
    row.metadata.completionTokens,
    allowUnknownCost,
  )

  return {
    caseId: evalCase.id,
    coherenceCohesionAbsDelta: criterionDeltas[1] ?? 0,
    costUsd,
    criterionMae: average(criterionDeltas) ?? 0,
    exactOverall: overallAbsDelta === 0,
    grammaticalRangeAbsDelta: criterionDeltas[3] ?? 0,
    hasVocabularyEnhancements: hasVocabularyEnhancements(row),
    lexicalResourceAbsDelta: criterionDeltas[2] ?? 0,
    model: row.metadata.model,
    overallAbsDelta,
    quoteAlignmentRate,
    repeatIndex: row.metadata.repeatIndex,
    schemaSuccess: true,
    suggestionCount: countFeedbackItems(row, 'suggestions'),
    taskResponseAbsDelta: criterionDeltas[0] ?? 0,
    target,
    vocabularyEnhancementCount: countVocabularyEnhancements(row),
    weaknessCount: countFeedbackItems(row, 'weaknesses'),
    withinHalfOverall: overallAbsDelta <= 0.5,
  }
}

function aggregateModelMetrics(
  model: string,
  rows: GradingEvalOutputRow[],
  details: GradingEvalDetail[],
  casesById: Map<string, GradingEvalCase>,
): GradingEvalModelMetrics {
  const successfulRows = rows.filter((row) => row.metadata.schemaSuccess)
  const costValues = details.map((detail) => detail.costUsd).filter((value): value is number => value !== null)
  const coveredCaseIds = new Set(rows.map((row) => row.metadata.caseId))
  const missingRuns = findMissingRuns(rows, Array.from(casesById.keys()))
  const averageCostUsd = average(costValues)

  return {
    averageCompletionTokens: average(rows.map((row) => row.metadata.completionTokens)) ?? 0,
    averageCostUsd,
    averagePromptTokens: average(rows.map((row) => row.metadata.promptTokens)) ?? 0,
    averageTotalTokens: average(rows.map((row) => row.metadata.totalTokens)) ?? 0,
    averageVocabularyEnhancementCount: average(details.map((detail) => detail.vocabularyEnhancementCount)),
    caseCount: coveredCaseIds.size,
    costPer100EssaysUsd: averageCostUsd === null ? null : averageCostUsd * 100,
    exactOverallRate: rate(details.filter((detail) => detail.exactOverall).length, details.length),
    lexicalResourceMae: averageCriterionMae(details, 'lexicalResource'),
    coherenceCohesionMae: averageCriterionMae(details, 'coherenceCohesion'),
    grammaticalRangeMae: averageCriterionMae(details, 'grammaticalRange'),
    maxOverallSwing: computeMaxOverallSwing(rows),
    missingRunCount: missingRuns.length,
    missingRunExamples: missingRuns.slice(0, 10),
    model,
    nonStopFinishRate: rate(rows.filter((row) => row.metadata.finishReason && row.metadata.finishReason !== 'stop').length, rows.length),
    overallMae: average(details.map((detail) => detail.overallAbsDelta)),
    parseFailureRate: rate(rows.filter((row) => row.metadata.failureType === 'parse').length, rows.length),
    p50LatencyMs: percentile(rows.map((row) => row.metadata.latencyMs), 0.5),
    p95LatencyMs: percentile(rows.map((row) => row.metadata.latencyMs), 0.95),
    providerFailureRate: rate(rows.filter((row) => row.metadata.failureType === 'provider').length, rows.length),
    quoteAlignmentRate: average(details.map((detail) => detail.quoteAlignmentRate).filter((value): value is number => value !== null)),
    requestCount: rows.length,
    schemaFailureRate: rate(rows.filter((row) => row.metadata.failureType === 'schema').length, rows.length),
    successfulCount: successfulRows.length,
    taskResponseMae: averageCriterionMae(details, 'taskResponse'),
    vocabularyEnhancementPresenceRate: rate(details.filter((detail) => detail.hasVocabularyEnhancements).length, details.length),
    withinHalfOverallRate: rate(details.filter((detail) => detail.withinHalfOverall).length, details.length),
    rewritePresenceRate: computeRewritePresenceRate(rows),
    crossCriterionDuplicateRate: computeCrossCriterionDuplicateRate(rows),
    severityStabilityScore: computeSeverityStabilityScore(rows),
  }
}

function validateModelPricing(rows: GradingEvalOutputRow[], allowUnknownCost: boolean): void {
  const modelNames = new Set(rows.map((row) => row.metadata.model))
  modelNames.forEach((model) => assertKnownGradingEvalModelPricing(model, allowUnknownCost))
}

function averageCriterionMae(
  details: GradingEvalDetail[],
  key: keyof GradingEvalTarget,
): number | null {
  const deltaKeyByTarget: Record<keyof GradingEvalTarget, keyof GradingEvalDetail> = {
    overallBand: 'overallAbsDelta',
    taskResponse: 'taskResponseAbsDelta',
    coherenceCohesion: 'coherenceCohesionAbsDelta',
    lexicalResource: 'lexicalResourceAbsDelta',
    grammaticalRange: 'grammaticalRangeAbsDelta',
  }
  const deltaKey = deltaKeyByTarget[key]
  return average(details.map((detail) => Number(detail[deltaKey])))
}

/**
 * Normalize text for comparison: trim + collapse whitespace + lowercase.
 */
function normalizeSpanForComparison(text: string): string {
  return text
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
}

/**
 * Compute rewrite-presence rate for critical/major errors.
 * (count of critical/major with correction !== normalized text) / (count of critical/major)
 * Returns null if no critical/major errors present.
 */
function computeRewritePresenceRate(rows: GradingEvalOutputRow[]): number | null {
  let criticalMajorCount = 0
  let rewrittenCount = 0

  for (const row of rows) {
    if (!row.parsedOutput || !row.metadata.schemaSuccess) continue

    for (const error of row.parsedOutput.errors) {
      for (const example of error.examples) {
        const severity = example.severity
        if (severity !== 'critical' && severity !== 'major') continue

        criticalMajorCount++
        const normalizedText = normalizeSpanForComparison(example.text)
        const normalizedCorrection = normalizeSpanForComparison(example.correction)
        if (normalizedText !== normalizedCorrection) {
          rewrittenCount++
        }
      }
    }
  }

  return criticalMajorCount > 0 ? rewrittenCount / criticalMajorCount : null
}

/**
 * Compute cross-criterion duplicate rate.
 * (count of distinct spans appearing in 2+ criteria) / (total distinct spans)
 * Returns null if no errors present.
 */
function computeCrossCriterionDuplicateRate(rows: GradingEvalOutputRow[]): number | null {
  const spanToCriteria = new Map<string, Set<string>>()

  for (const row of rows) {
    if (!row.parsedOutput || !row.metadata.schemaSuccess) continue

    for (const error of row.parsedOutput.errors) {
      for (const example of error.examples) {
        const normalized = normalizeSpanForComparison(example.text)
        if (!spanToCriteria.has(normalized)) {
          spanToCriteria.set(normalized, new Set())
        }
        spanToCriteria.get(normalized)!.add(example.criterion)
      }
    }
  }

  if (spanToCriteria.size === 0) return null

  let duplicateCount = 0
  for (const criteria of spanToCriteria.values()) {
    if (criteria.size >= 2) {
      duplicateCount++
    }
  }

  return duplicateCount / spanToCriteria.size
}

/**
 * Compute severity stability score.
 * For each errorType, find the modal (most common) severity.
 * Then compute: (sum of errors matching their type's modal severity) / (total errors with both errorType and severity)
 * Returns null if no errors with both fields present.
 */
function computeSeverityStabilityScore(rows: GradingEvalOutputRow[]): number | null {
  const errorTypeToSeverities = new Map<string, string[]>()
  let totalWithBothFields = 0

  // Collect all severities per errorType
  for (const row of rows) {
    if (!row.parsedOutput || !row.metadata.schemaSuccess) continue

    for (const error of row.parsedOutput.errors) {
      for (const example of error.examples) {
        if (!example.errorType || !example.severity) continue

        totalWithBothFields++
        if (!errorTypeToSeverities.has(example.errorType)) {
          errorTypeToSeverities.set(example.errorType, [])
        }
        errorTypeToSeverities.get(example.errorType)!.push(example.severity)
      }
    }
  }

  if (totalWithBothFields === 0) return null

  // Compute modal severity per errorType
  const errorTypeToModal = new Map<string, string>()
  for (const [errorType, severities] of errorTypeToSeverities.entries()) {
    const severityCount = new Map<string, number>()
    for (const severity of severities) {
      severityCount.set(severity, (severityCount.get(severity) ?? 0) + 1)
    }
    const modal = Array.from(severityCount.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? severities[0]
    errorTypeToModal.set(errorType, modal)
  }

  // Count matches to modal
  let matchCount = 0
  for (const row of rows) {
    if (!row.parsedOutput || !row.metadata.schemaSuccess) continue

    for (const error of row.parsedOutput.errors) {
      for (const example of error.examples) {
        if (!example.errorType || !example.severity) continue

        const modal = errorTypeToModal.get(example.errorType)
        if (example.severity === modal) {
          matchCount++
        }
      }
    }
  }

  return matchCount / totalWithBothFields
}

function groupRowsByModel(rows: GradingEvalOutputRow[]): Map<string, GradingEvalOutputRow[]> {
  const grouped = new Map<string, GradingEvalOutputRow[]>()
  rows.forEach((row) => {
    grouped.set(row.metadata.model, [...(grouped.get(row.metadata.model) ?? []), row])
  })
  return grouped
}

function computeMaxOverallSwing(rows: GradingEvalOutputRow[]): number | null {
  const byCase = new Map<string, number[]>()
  rows.forEach((row) => {
    if (!row.parsedOutput || !row.metadata.schemaSuccess) return
    byCase.set(row.metadata.caseId, [...(byCase.get(row.metadata.caseId) ?? []), row.parsedOutput.overallBand])
  })
  const swings = Array.from(byCase.values()).map((bands) => Math.max(...bands) - Math.min(...bands))
  return average(swings) === null ? null : Math.max(...swings)
}

function findMissingRuns(rows: GradingEvalOutputRow[], caseIds: string[]): string[] {
  const repeatCount = Math.max(1, ...rows.map((row) => row.metadata.repeatIndex + 1))
  const present = new Set(rows.map((row) => `${row.metadata.caseId}#${row.metadata.repeatIndex}`))
  const missing: string[] = []

  for (const caseId of caseIds) {
    for (let repeatIndex = 0; repeatIndex < repeatCount; repeatIndex += 1) {
      const key = `${caseId}#${repeatIndex}`
      if (!present.has(key)) missing.push(key)
    }
  }

  return missing
}
