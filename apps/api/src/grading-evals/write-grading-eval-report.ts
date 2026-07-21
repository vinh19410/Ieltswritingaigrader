import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { GradingEvalCase } from './grading-eval-contracts'
import type { GradingEvalDetail, GradingEvalModelMetrics } from './grading-eval-metrics'

export interface WriteGradingEvalReportOptions {
  caseCount: number
  command: string
  details: GradingEvalDetail[]
  metrics: GradingEvalModelMetrics[]
  modelNames: string[]
  reportDir: string
  runOutputPath: string
  startedAt: Date
}

export async function writeGradingEvalReport(options: WriteGradingEvalReportOptions): Promise<{
  csvPath: string
  humanReviewTemplatePath: string
  jsonPath: string
  markdownPath: string
}> {
  await mkdir(options.reportDir, { recursive: true })
  const markdownPath = join(options.reportDir, 'grading-eval-report.md')
  const csvPath = join(options.reportDir, 'grading-eval-details.csv')
  const jsonPath = join(options.reportDir, 'grading-eval-details.json')
  const humanReviewTemplatePath = join(options.reportDir, 'human-feedback-review-template.csv')

  await writeFile(markdownPath, createMarkdownReport(options), 'utf8')
  await writeFile(csvPath, createDetailCsv(options.details), 'utf8')
  await writeFile(jsonPath, JSON.stringify({ metrics: options.metrics, details: options.details }, null, 2), 'utf8')
  await writeFile(humanReviewTemplatePath, createHumanReviewTemplate(options.details, options.modelNames), 'utf8')

  return { csvPath, humanReviewTemplatePath, jsonPath, markdownPath }
}

export function createMarkdownReport(options: WriteGradingEvalReportOptions): string {
  return [
    '# Grading Eval Report',
    '',
    `Generated: ${options.startedAt.toISOString()}`,
    `Command: \`${options.command}\``,
    `Run output: \`${options.runOutputPath}\``,
    `Expected case count: ${options.caseCount}`,
    `Models: ${options.modelNames.join(', ')}`,
    '',
    '## Model Metrics',
    '',
    [
      '| Model | Cases | Missing runs | Requests | Success | Overall MAE | Within 0.5 | Provider fail | Parse fail | Schema fail | p95 latency | Cost/request | Cost/100 |',
      '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
      ...options.metrics.map((metric) => [
        metric.model,
        `${metric.caseCount}/${options.caseCount}`,
        metric.missingRunCount,
        metric.requestCount,
        metric.successfulCount,
        formatNumber(metric.overallMae),
        formatPercent(metric.withinHalfOverallRate),
        formatPercent(metric.providerFailureRate),
        formatPercent(metric.parseFailureRate),
        formatPercent(metric.schemaFailureRate),
        formatNumber(metric.p95LatencyMs),
        formatUsd(metric.averageCostUsd),
        formatUsd(metric.costPer100EssaysUsd),
      ].join(' | ')).map((row) => `| ${row} |`),
    ].join('\n'),
    '',
    '## Worst Cases',
    '',
    ...options.metrics.flatMap((metric) => createWorstCaseSection(metric.model, options.details)),
    '## Missing Matrix Cells',
    '',
    ...options.metrics.flatMap(createMissingRunSection),
    '',
    '## Notes',
    '',
    '- Generated criterion bands are validated as integers from 4 through 9.',
    '- Reported overall bands are derived from the four validated criteria and rounded to the nearest 0.5.',
    '- Teacher/reference target criteria may remain half bands for calibration continuity; they are not generated product scores.',
    '- Full essay text is intentionally omitted from this report.',
    '- Raw model outputs stay in the ignored eval output path.',
    '- Human feedback review template generated for optional blind review.',
    '',
    '## Open Questions',
    '',
    '- Is the private dataset large enough for a switch decision?',
    '- Should a human reviewer blind-rank sampled feedback before changing model policy?',
  ].join('\n')
}

export function createDetailCsv(details: GradingEvalDetail[]): string {
  const header = [
    'case_id',
    'model',
    'repeat_index',
    'overall_abs_delta',
    'criterion_mae',
    'within_half_overall',
    'exact_overall',
    'quote_alignment_rate',
    'weakness_count',
    'suggestion_count',
    'vocabulary_enhancement_count',
    'has_vocabulary_enhancements',
    'cost_usd',
  ]
  const rows = details.map((detail) => [
    detail.caseId,
    detail.model,
    detail.repeatIndex,
    detail.overallAbsDelta,
    detail.criterionMae,
    detail.withinHalfOverall,
    detail.exactOverall,
    detail.quoteAlignmentRate ?? '',
    detail.weaknessCount,
    detail.suggestionCount,
    detail.vocabularyEnhancementCount,
    detail.hasVocabularyEnhancements,
    detail.costUsd ?? '',
  ])
  return [header, ...rows].map((row) => row.map(escapeCsv).join(',')).join('\n') + '\n'
}

export function createHumanReviewTemplate(details: GradingEvalDetail[], modelNames: string[]): string {
  const models = modelNames.slice(0, 2)
  const header = ['case_id', 'repeat_index', 'model_a', 'model_b', 'better_feedback', 'reason']
  if (models.length < 2) return `${header.join(',')}\n`

  const seen = new Set<string>()
  const rows = details.flatMap((detail) => {
    const key = `${detail.caseId}:${detail.repeatIndex}`
    if (seen.has(key)) return []
    seen.add(key)
    return [[detail.caseId, detail.repeatIndex, 'model_a', 'model_b', '', '']]
  })

  return [
    header,
    ...rows,
    [`# model_a=${models[0]}`, '', '', '', '', ''],
    [`# model_b=${models[1]}`, '', '', '', '', ''],
  ].map((row) => row.map(escapeCsv).join(',')).join('\n') + '\n'
}

export function countEvalTaskDistribution(cases: GradingEvalCase[]): {
  task1: number
  task2: number
} {
  return {
    task1: cases.filter((evalCase) => evalCase.task === 'task1').length,
    task2: cases.filter((evalCase) => evalCase.task === 'task2').length,
  }
}

function createWorstCaseSection(model: string, details: GradingEvalDetail[]): string[] {
  const worstCases = details
    .filter((detail) => detail.model === model)
    .sort((a, b) => b.overallAbsDelta - a.overallAbsDelta)
    .slice(0, 5)

  return [
    `### ${model}`,
    '',
    worstCases.length === 0
      ? '- No successful scored outputs.'
      : worstCases.map((detail) => `- ${detail.caseId}: overall delta ${detail.overallAbsDelta.toFixed(1)}; criterion MAE ${detail.criterionMae.toFixed(2)}`).join('\n'),
    '',
  ]
}

function createMissingRunSection(metric: GradingEvalModelMetrics): string[] {
  return [
    `### ${metric.model}`,
    '',
    metric.missingRunCount === 0
      ? '- None.'
      : `- ${metric.missingRunCount} missing run(s). Examples: ${metric.missingRunExamples.join(', ')}`,
    '',
  ]
}

function escapeCsv(value: unknown): string {
  const text = String(value)
  if (!/[",\n\r]/u.test(text)) return text
  return `"${text.replace(/"/g, '""')}"`
}

function formatNumber(value: number | null): string {
  return value === null ? 'n/a' : value.toFixed(value >= 10 ? 0 : 2)
}

function formatPercent(value: number): string {
  return `${(value * 100).toFixed(1)}%`
}

function formatUsd(value: number | null): string {
  return value === null ? 'n/a' : `$${value.toFixed(4)}`
}
