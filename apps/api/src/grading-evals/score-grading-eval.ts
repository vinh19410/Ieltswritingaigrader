import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { loadGradingEvalCases } from './load-grading-eval-cases'
import { computeGradingEvalMetrics } from './grading-eval-metrics'
import { readGradingEvalOutputRows } from './write-grading-eval-output'
import { writeGradingEvalReport } from './write-grading-eval-report'
import { computePlantedFlawDetectionSummary } from './grading-eval-detection-metrics'
import { computeShadowEnforcementSummary } from './shadow-enforcement-check'

interface ScoreGradingEvalArgs {
  allowUnknownCost: boolean
  inputPath: string
  reportDir: string
  runsPath: string
}

const SCORE_BOOLEAN_FLAGS = new Set(['allow-unknown-cost'])
const SCORE_VALUE_FLAGS = new Set(['input', 'report-dir', 'runs'])

export async function scoreGradingEval(rawArgs: string[] = process.argv.slice(2)): Promise<void> {
  const args = parseScoreGradingEvalArgs(rawArgs)
  const commandArgs = normalizeForwardedArgs(rawArgs)
  const cases = await loadGradingEvalCases(args.inputPath)
  const rows = await readGradingEvalOutputRows(args.runsPath)
  const { details, metrics } = computeGradingEvalMetrics({
    allowUnknownCost: args.allowUnknownCost,
    cases,
    rows,
  })

  const reportPaths = await writeGradingEvalReport({
    caseCount: cases.length,
    command: ['pnpm --filter @writebuddy/api score:grading-eval --', ...commandArgs].join(' '),
    details,
    metrics,
    modelNames: metrics.map((metric) => metric.model),
    reportDir: args.reportDir,
    runOutputPath: args.runsPath,
    startedAt: new Date(),
  })

  console.log(`Wrote grading eval report: ${reportPaths.markdownPath}`)
  console.log(`Wrote grading eval details: ${reportPaths.csvPath}`)

  // Planted-flaw detection + shadow enforcement are companion artifacts: the
  // main report covers band accuracy, these cover strictness (recall of the
  // planted taxonomy codes) and production write-path compliance the runner
  // itself never exercises.
  const detection = computePlantedFlawDetectionSummary(cases, rows)
  const shadow = computeShadowEnforcementSummary(rows, cases)
  await writeStrictnessArtifact(args.reportDir, detection, shadow)
}

function parseScoreGradingEvalArgs(rawArgs: string[]): ScoreGradingEvalArgs {
  const args = normalizeForwardedArgs(rawArgs)
  const parsed = new Map<string, string | boolean>()

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index]
    if (!arg.startsWith('--')) throw new Error(`Unexpected argument: ${arg}`)
    const flag = arg.slice(2)

    if (SCORE_BOOLEAN_FLAGS.has(flag)) {
      parsed.set(flag, true)
      continue
    }

    if (!SCORE_VALUE_FLAGS.has(flag)) throw new Error(`Unknown option: ${arg}`)
    const value = args[index + 1]
    if (!value || value.startsWith('--')) throw new Error(`Missing value for ${arg}`)
    parsed.set(flag, value)
    index += 1
  }

  const inputPath = getString(parsed, 'input')
  const runsPath = getString(parsed, 'runs')
  const reportDir = getString(parsed, 'report-dir')
  if (!inputPath) throw new Error('Missing required --input <cases.json>')
  if (!runsPath) throw new Error('Missing required --runs <eval-output.jsonl>')
  if (!reportDir) throw new Error('Missing required --report-dir <dir>')

  return {
    allowUnknownCost: parsed.get('allow-unknown-cost') === true,
    inputPath,
    reportDir,
    runsPath,
  }
}

function normalizeForwardedArgs(rawArgs: string[]): string[] {
  return rawArgs[0] === '--' ? rawArgs.slice(1) : rawArgs
}

function getString(parsed: Map<string, string | boolean>, key: string): string | undefined {
  const value = parsed.get(key)
  return typeof value === 'string' ? value : undefined
}

if (require.main === module) {
  scoreGradingEval().catch((error: unknown) => {
    console.error(error)
    process.exit(1)
  })
}

/**
 * Write the planted-flaw detection + shadow-enforcement companion artifact next
 * to the main report. Markdown for the operator, JSON for tooling.
 */
async function writeStrictnessArtifact(
  reportDir: string,
  detection: ReturnType<typeof computePlantedFlawDetectionSummary>,
  shadow: ReturnType<typeof computeShadowEnforcementSummary>,
): Promise<void> {
  const recallLine =
    detection.aggregateRecall === null
      ? 'n/a (no taxonomy-tagged cases in corpus)'
      : `${(detection.aggregateRecall * 100).toFixed(1)}%`
  const lines = [
    '# Planted-Flaw Detection and Shadow Enforcement',
    '',
    '## Planted-flaw detection (taxonomy vocabulary only)',
    `- Aggregate per-case recall: ${recallLine}`,
    `- Measured cases: ${detection.measuredCaseCount}`,
    `- Precision-weighted pass (recall >= 90% AND zero fabricated guard errors): ${detection.pass}`,
    `- Excluded non-taxonomy tags (reported, never silently dropped): ${
      detection.excludedNonTaxonomyTags.length > 0
        ? detection.excludedNonTaxonomyTags.join(', ')
        : 'none'
    }`,
    `- Fabricated critical/major taskResponse errors on FP-guard cases: ${detection.fabricatedTaskResponseErrors.length}`,
    '',
    'Per-case recall:',
    ...detection.perCase.map(
      (entry) =>
        `- ${entry.caseId}: ${((entry.recall ?? 0) * 100).toFixed(0)}% (${entry.detectedTags.join(', ') || 'none'} of ${entry.expectedTags.join(', ')})`,
    ),
    '',
    '## Shadow enforcement (production write-path replay)',
    '- Would-be rejection = rows needing at least one retry; the final-attempt',
    '- degrade below is how many of those the strip salvages, so user-facing',
    '- failure = rejection rate minus degradation-strip rate.',
    `- Would-be rejection rate: ${(shadow.wouldBeRejectionRate * 100).toFixed(2)}%`,
    `- Final-attempt degradation-strip rate: ${(shadow.degradationStripRate * 100).toFixed(2)}%`,
    `- Task 1: checked=${shadow.task1.rowsChecked} rejected=${shadow.task1.rowsRejected}`,
    `- Task 2: checked=${shadow.task2.rowsChecked} rejected=${shadow.task2.rowsRejected} degraded=${shadow.task2.rowsDegraded} strippedExamples=${shadow.task2.strippedExampleCount}`,
    ...Object.entries({ ...shadow.task1.rejectionReasons, ...shadow.task2.rejectionReasons }).map(
      ([reason, count]) => `- Rejection: ${reason} x${count}`,
    ),
    '',
  ]
  const dir = resolve(process.cwd(), reportDir)
  await mkdir(dir, { recursive: true })
  const base = resolve(dir, 'planted-flaw-and-shadow-report')
  await writeFile(`${base}.md`, lines.join('\n'), 'utf8')
  await writeFile(`${base}.json`, JSON.stringify({ detection, shadow }, null, 2), 'utf8')
  console.log(`Wrote planted-flaw and shadow-enforcement report: ${base}.md`)
}
