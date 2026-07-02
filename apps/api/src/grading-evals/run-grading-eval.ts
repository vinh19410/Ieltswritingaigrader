import pLimit from 'p-limit'
import { resolve, sep } from 'node:path'
import { callGradingModel } from './call-grading-model'
import { loadGradingEvalCases } from './load-grading-eval-cases'
import { parseGradingEvalArgs, GradingEvalUsageError } from './parse-grading-eval-args'
import { writeGradingEvalOutputRows } from './write-grading-eval-output'
import type { GradingEvalCase, GradingEvalOutputRow } from './grading-eval-contracts'
import {
  createGradingOpenAiClient,
  GRADING_OPENAI_MAX_RETRIES,
  GRADING_OPENAI_TIMEOUT_MS,
} from '../grading/grading-openai-runtime'

export const GRADING_EVAL_OPENAI_TIMEOUT_MS = GRADING_OPENAI_TIMEOUT_MS
export const GRADING_EVAL_OPENAI_MAX_RETRIES = GRADING_OPENAI_MAX_RETRIES

export interface RunGradingEvalResult {
  caseCount: number
  dryRun: boolean
  modelNames: string[]
  outputPath: string
  repeat: number
  rowCount: number
}

export async function runGradingEval(
  rawArgs: string[] = process.argv.slice(2),
  env: NodeJS.ProcessEnv = process.env,
): Promise<RunGradingEvalResult> {
  const args = parseGradingEvalArgs(rawArgs, env)
  const cases = applyLimit(await loadGradingEvalCases(args.inputPath), args.limit)
  const matrix = createRunMatrix(cases, args.modelNames, args.repeat)

  if (args.dryRun) {
    printDryRunSummary(args.inputPath, args.outputPath, cases, args.modelNames, args.repeat, matrix.length)
    return {
      caseCount: cases.length,
      dryRun: true,
      modelNames: args.modelNames,
      outputPath: args.outputPath,
      repeat: args.repeat,
      rowCount: matrix.length,
    }
  }

  if (!env.OPENAI_API_KEY) {
    throw new GradingEvalUsageError('OPENAI_API_KEY is required unless --dry-run is set')
  }

  assertSafeOutputPath(args.outputPath, args.allowUnsafeOutput)

  const openai = createGradingOpenAiClient({
    apiKey: env.OPENAI_API_KEY,
    baseURL: env.OPENAI_BASE_URL,
  })
  const limit = pLimit(args.concurrency)
  const rows = await Promise.all(
    matrix.map((item) => limit(() => callGradingModel({
      evalCase: item.evalCase,
      maxAttempts: args.maxAttempts,
      model: item.model,
      openai,
      repeatIndex: item.repeatIndex,
    }))),
  )

  await writeGradingEvalOutputRows(args.outputPath, rows)
  printRunSummary(args.outputPath, rows)

  return {
    caseCount: cases.length,
    dryRun: false,
    modelNames: args.modelNames,
    outputPath: args.outputPath,
    repeat: args.repeat,
    rowCount: rows.length,
  }
}

function assertSafeOutputPath(outputPath: string, allowUnsafeOutput: boolean): void {
  if (allowUnsafeOutput) return
  const safeOutputDir = resolve('src/grading-evals/output')
  const resolvedOutputPath = resolve(outputPath)
  if (resolvedOutputPath === safeOutputDir || resolvedOutputPath.startsWith(`${safeOutputDir}${sep}`)) return
  throw new GradingEvalUsageError(
    'Raw eval output must stay under src/grading-evals/output/. Pass --allow-unsafe-output to override.',
  )
}

function applyLimit(cases: GradingEvalCase[], limit: number | undefined): GradingEvalCase[] {
  return limit === undefined ? cases : cases.slice(0, limit)
}

function createRunMatrix(cases: GradingEvalCase[], modelNames: string[], repeat: number): Array<{
  evalCase: GradingEvalCase
  model: string
  repeatIndex: number
}> {
  const matrix: Array<{
    evalCase: GradingEvalCase
    model: string
    repeatIndex: number
  }> = []

  for (const evalCase of cases) {
    for (const model of modelNames) {
      for (let repeatIndex = 0; repeatIndex < repeat; repeatIndex += 1) {
        matrix.push({ evalCase, model, repeatIndex })
      }
    }
  }

  return matrix
}

function printDryRunSummary(
  inputPath: string,
  outputPath: string,
  cases: GradingEvalCase[],
  modelNames: string[],
  repeat: number,
  rowCount: number,
): void {
  console.log(`Eval dry-run OK: ${cases.length} cases x ${modelNames.length} model(s) x ${repeat} repeat(s) = ${rowCount} run(s).`)
  console.log(`Input: ${inputPath}`)
  console.log(`Models: ${modelNames.join(', ')}`)
  console.log(`Case ids: ${cases.map((evalCase) => evalCase.id).join(', ')}`)
  console.log(`Output: ${outputPath}`)
}

function printRunSummary(outputPath: string, rows: GradingEvalOutputRow[]): void {
  const failed = rows.filter((row) => !row.metadata.schemaSuccess).length
  console.log(`Eval run complete: ${rows.length} row(s), ${failed} failed parse/schema/provider row(s).`)
  console.log(`Output: ${outputPath}`)
}

if (require.main === module) {
  runGradingEval().catch((error: unknown) => {
    if (error instanceof GradingEvalUsageError) {
      console.error(error.message)
      process.exit(1)
    }

    console.error(error)
    process.exit(1)
  })
}
