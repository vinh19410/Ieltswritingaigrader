import type { CriteriaScore, GrammarError, StrengthItem, SuggestionItem } from './grading-contracts.js'
import {
  DEFAULT_PDF_EXPORT_CRITERION_LABELS,
  PDF_EXPORT_DEFAULT_BRAND,
  PDF_EXPORT_DEFAULT_DISCLAIMER,
  PDF_EXPORT_FULL_TEST_OVERALL_NOTE,
  PDF_EXPORT_MAX_ERROR_EXAMPLES,
  type PdfExportCriterion,
  type PdfExportCriterionLabels,
  type PdfExportDocument,
  type PdfExportErrorExample,
  type PdfExportTaskSection,
} from './grading-pdf-document-contracts.js'

/**
 * Builders live next to the schema so the web app and the API produce byte-identical documents
 * from their own data sources.
 */

/** Everything the builders read off a graded result. Structural so both callers' types satisfy it. */
export interface PdfExportGradingResult {
  overallBand: number
  taskResponse: CriteriaScore
  coherenceCohesion: CriteriaScore
  lexicalResource: CriteriaScore
  grammaticalRange: CriteriaScore
  errors: GrammarError[]
  wordCount?: number
  wordCountWarning?: { status: 'under' | 'over'; messageVi: string } | null
  strengthsSummary?: string[]
  fullEssayRewrite?: string
}

export interface PdfExportNoResponseResult {
  status: 'no_response'
}

export type PdfExportTaskResult = PdfExportGradingResult | PdfExportNoResponseResult

export interface PdfExportQuestionSummary {
  task?: string
  type?: string
  title?: string
  prompt?: string
  imageUrl?: string
}

export function roundToNearestHalf(value: number): number {
  return Math.round(value * 2) / 2
}

/** Official IELTS Full Test weight: Task 2 counts double Task 1. */
export function fullTestOverallBand(task1Band: number, task2Band: number): number {
  return roundToNearestHalf((task1Band + 2 * task2Band) / 3)
}

export function isNoResponseGradingResult(
  result: PdfExportTaskResult | null | undefined,
): result is PdfExportNoResponseResult {
  return Boolean(result && 'status' in result && result.status === 'no_response')
}

export function isGradedPdfExportResult(
  result: PdfExportTaskResult | null | undefined,
): result is PdfExportGradingResult {
  return Boolean(result && !isNoResponseGradingResult(result))
}

export function getFullTestTaskBand(result: PdfExportTaskResult | null | undefined): number | null {
  if (!result) return null
  return isNoResponseGradingResult(result) ? 0 : result.overallBand
}

function normalizeStrength(item: string | StrengthItem): string {
  return typeof item === 'string' ? item : item.text
}

function normalizeSuggestion(item: string | SuggestionItem): string {
  if (typeof item === 'string') return item
  return `${item.problem} → ${item.fix}${item.explanation ? ` (${item.explanation})` : ''}`
}

function mapCriteria(
  result: Pick<
    PdfExportGradingResult,
    'taskResponse' | 'coherenceCohesion' | 'lexicalResource' | 'grammaticalRange'
  >,
  labels: PdfExportCriterionLabels = DEFAULT_PDF_EXPORT_CRITERION_LABELS,
): PdfExportCriterion[] {
  const entries: Array<[keyof PdfExportCriterionLabels, CriteriaScore]> = [
    ['taskResponse', result.taskResponse],
    ['coherenceCohesion', result.coherenceCohesion],
    ['lexicalResource', result.lexicalResource],
    ['grammaticalRange', result.grammaticalRange],
  ]

  return entries.map(([key, score]) => ({
    key,
    label: labels[key],
    band: score.band,
    description: score.description,
    strengths: score.strengths.map(normalizeStrength),
    weaknesses: score.weaknesses,
    suggestions: score.suggestions.map(normalizeSuggestion),
  }))
}

export function collectTopErrorExamples(
  errors: GrammarError[],
  max = PDF_EXPORT_MAX_ERROR_EXAMPLES,
): PdfExportErrorExample[] {
  const collected: PdfExportErrorExample[] = []
  for (const group of errors) {
    for (const example of group.examples) {
      collected.push({
        category: group.category,
        text: example.text,
        correction: example.correction,
        explanation: example.explanation,
      })
      if (collected.length >= max) return collected
    }
  }
  return collected
}

function buildGradedTaskSection(input: {
  taskKey: PdfExportTaskSection['taskKey']
  taskLabel: string
  result: PdfExportGradingResult
  essayContent?: string | null
  question?: PdfExportQuestionSummary | null
  criterionLabels?: PdfExportCriterionLabels
}): PdfExportTaskSection {
  return {
    taskKey: input.taskKey,
    taskLabel: input.taskLabel,
    questionTitle: input.question?.title,
    questionType: input.question?.type,
    prompt: input.question?.prompt,
    overallBand: input.result.overallBand,
    wordCount: input.result.wordCount,
    // Legacy stored `over` warnings are not user-facing in UI or PDF.
    wordCountWarning:
      input.result.wordCountWarning?.status === 'under'
        ? input.result.wordCountWarning.messageVi
        : undefined,
    criteria: mapCriteria(input.result, input.criterionLabels),
    strengthsSummary: input.result.strengthsSummary,
    essay: input.essayContent?.trim() ? input.essayContent : undefined,
    topErrors: collectTopErrorExamples(input.result.errors),
    improvedEssay: input.result.fullEssayRewrite,
  }
}

function taskLabelFor(question?: PdfExportQuestionSummary | null): string {
  if (question?.task === 'task1') return 'Task 1'
  if (question?.task === 'task2') return 'Task 2'
  return 'Task'
}

export function buildSingleGradingPdfDocument(input: {
  result: PdfExportGradingResult
  essayContent?: string | null
  question?: PdfExportQuestionSummary | null
  exportedAt?: Date
  brand?: string
  title?: string
  disclaimer?: string
  criterionLabels?: PdfExportCriterionLabels
}): PdfExportDocument {
  const exportedAt = input.exportedAt ?? new Date()
  return {
    mode: 'single',
    brand: input.brand ?? PDF_EXPORT_DEFAULT_BRAND,
    exportedAtIso: exportedAt.toISOString(),
    title: input.title ?? 'IELTS Writing Study Report',
    overallBand: input.result.overallBand,
    sections: [
      buildGradedTaskSection({
        taskKey: 'single',
        taskLabel: taskLabelFor(input.question),
        result: input.result,
        essayContent: input.essayContent,
        question: input.question,
        criterionLabels: input.criterionLabels,
      }),
    ],
    disclaimer: input.disclaimer ?? PDF_EXPORT_DEFAULT_DISCLAIMER,
  }
}

function unavailableSection(
  taskKey: 'task1' | 'task2',
  taskLabel: string,
  reason: string,
): PdfExportTaskSection {
  return {
    taskKey,
    taskLabel,
    unavailable: true,
    unavailableReason: reason,
    criteria: [],
    topErrors: [],
  }
}

export function buildFullTestGradingPdfDocument(input: {
  task1Result: PdfExportTaskResult | null
  task2Result: PdfExportTaskResult | null
  task1EssayContent?: string | null
  task2EssayContent?: string | null
  task1Question?: PdfExportQuestionSummary | null
  task2Question?: PdfExportQuestionSummary | null
  exportedAt?: Date
  brand?: string
  title?: string
  disclaimer?: string
  criterionLabels?: PdfExportCriterionLabels
  unavailableLabels?: { missing: string; noResponse: string }
}): PdfExportDocument {
  const exportedAt = input.exportedAt ?? new Date()
  const missingLabel = input.unavailableLabels?.missing ?? 'Result unavailable'
  const noResponseLabel = input.unavailableLabels?.noResponse ?? 'No response'

  const task1Band = getFullTestTaskBand(input.task1Result)
  const task2Band = getFullTestTaskBand(input.task2Result)
  const overallBand =
    input.task1Result && input.task2Result
      ? fullTestOverallBand(task1Band ?? 0, task2Band ?? 0)
      : undefined

  const sections: PdfExportTaskSection[] = []

  for (const task of ['task1', 'task2'] as const) {
    const result = task === 'task1' ? input.task1Result : input.task2Result
    const label = task === 'task1' ? 'Task 1' : 'Task 2'

    if (isGradedPdfExportResult(result)) {
      sections.push(
        buildGradedTaskSection({
          taskKey: task,
          taskLabel: label,
          result,
          essayContent: task === 'task1' ? input.task1EssayContent : input.task2EssayContent,
          question: task === 'task1' ? input.task1Question : input.task2Question,
          criterionLabels: input.criterionLabels,
        }),
      )
    } else if (isNoResponseGradingResult(result)) {
      sections.push(unavailableSection(task, label, noResponseLabel))
    } else {
      sections.push(unavailableSection(task, label, missingLabel))
    }
  }

  return {
    mode: 'full-test',
    brand: input.brand ?? PDF_EXPORT_DEFAULT_BRAND,
    exportedAtIso: exportedAt.toISOString(),
    title: input.title ?? 'IELTS Full Test Study Report',
    overallBand,
    overallNote: PDF_EXPORT_FULL_TEST_OVERALL_NOTE,
    task1Band,
    task2Band,
    sections,
    disclaimer: input.disclaimer ?? PDF_EXPORT_DEFAULT_DISCLAIMER,
  }
}
