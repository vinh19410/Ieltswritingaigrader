import { loadGradingEvalCases } from './load-grading-eval-cases'
import { computeGradingEvalMetrics } from './grading-eval-metrics'
import { readGradingEvalOutputRows } from './write-grading-eval-output'
import { writeGradingEvalReport } from './write-grading-eval-report'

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
