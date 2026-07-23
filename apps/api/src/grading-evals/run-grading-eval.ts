import pLimit from 'p-limit'
import OpenAI from 'openai'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { resolve, sep } from 'node:path'
import { callWritingFrameworkModel } from './call-writing-framework-model'
import { loadWritingFrameworkEvalCases } from './load-grading-eval-cases'
import { parseGradingEvalArgs, GradingEvalUsageError } from './parse-grading-eval-args'
import { writeGradingEvalOutputRows } from './write-grading-eval-output'
import type { GradingEvalOutputRow, WritingFrameworkEvalCase } from './grading-eval-contracts'
import { createEvalArtifactHash, createProviderEndpointHash } from './eval-artifact-identity'
import {
  GRADING_OPENAI_MAX_RETRIES,
  GRADING_OPENAI_TIMEOUT_MS,
} from '../grading/grading-openai-runtime'

const execFileAsync = promisify(execFile)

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
  const cases = applyLimit(await loadWritingFrameworkEvalCases(args.inputPath), args.limit)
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

  const needsBaseline = cases.some((evalCase) =>
    (evalCase.surface === undefined || evalCase.surface === 'grading') && evalCase.expectations !== undefined,
  )
  if (needsBaseline && !args.baselineRunsPath) {
    throw new GradingEvalUsageError('--baseline-runs <baseline.jsonl> is required for live framework grading cases')
  }
  const needsJudge = cases.some((evalCase) => evalCase.expectations !== undefined)
  if (needsJudge && !args.judgeModel) {
    throw new GradingEvalUsageError('--judge-model <model> is required for live framework cases')
  }
  if (args.judgeModel && args.modelNames.includes(args.judgeModel)) {
    throw new GradingEvalUsageError('--judge-model must differ from every generation model')
  }
  if (needsJudge && !args.providerBaseUrl) {
    throw new GradingEvalUsageError('--provider-base-url <url> is required for live framework cases')
  }
  const baselineArtifactHash = args.baselineRunsPath
    ? await createEvalArtifactHash(args.baselineRunsPath)
    : undefined

  assertSafeOutputPath(args.outputPath, args.allowUnsafeOutput)

  // Eval may use a few provider retries for 429/TPM spikes; production grading
  // keeps maxRetries=0 and owns its own attempt budget.
  const openai = new OpenAI({
    apiKey: env.OPENAI_API_KEY,
    baseURL: args.providerBaseUrl ?? env.OPENAI_BASE_URL,
    timeout: GRADING_EVAL_OPENAI_TIMEOUT_MS,
    maxRetries: Math.max(GRADING_EVAL_OPENAI_MAX_RETRIES, 4),
  })
  const limit = pLimit(args.concurrency)
  const providerConfigHash = createProviderEndpointHash(args.providerBaseUrl ?? env.OPENAI_BASE_URL)
  // Only candidate framework runs (with a baseline artifact) pin live git identity so
  // the gate can reject self-baseline. Baseline stamp runs must not carry these fields.
  const candidateIdentity = baselineArtifactHash
    ? await readCandidateGitIdentity()
    : undefined
  const interCallDelayMs = Math.max(
    0,
    Number(env.OPENAI_EVAL_INTER_CALL_DELAY_MS ?? process.env.OPENAI_EVAL_INTER_CALL_DELAY_MS ?? 0) || 0,
  )
  const rows = (await Promise.all(
    matrix.map((item) => limit(async () => {
      const row = await callWritingFrameworkModel({
        evalCase: item.evalCase,
        maxAttempts: args.maxAttempts,
        model: item.model,
        judgeModel: args.judgeModel ?? item.model,
        openai,
        repeatIndex: item.repeatIndex,
        baselineArtifactHash,
      })
      // Optional spacing to stay under low provider TPM limits during full matrix runs.
      if (interCallDelayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, interCallDelayMs))
      }
      return row
    })),
  )).map((row) => ({
    ...row,
    metadata: {
      ...row.metadata,
      providerConfigHash,
      ...(candidateIdentity ? {
        candidateCommit: candidateIdentity.commit,
        candidateTreeHash: candidateIdentity.treeHash,
      } : {}),
    },
  }))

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

function applyLimit(cases: WritingFrameworkEvalCase[], limit: number | undefined): WritingFrameworkEvalCase[] {
  return limit === undefined ? cases : cases.slice(0, limit)
}

function createRunMatrix(cases: WritingFrameworkEvalCase[], modelNames: string[], repeat: number): Array<{
  evalCase: WritingFrameworkEvalCase
  model: string
  repeatIndex: number
}> {
  const matrix: Array<{
    evalCase: WritingFrameworkEvalCase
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
  cases: WritingFrameworkEvalCase[],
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

async function readCandidateGitIdentity(): Promise<{ commit: string; treeHash: string }> {
  try {
    const [{ stdout: commitStdout }, { stdout: treeStdout }] = await Promise.all([
      execFileAsync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }),
      execFileAsync('git', ['rev-parse', 'HEAD^{tree}'], { encoding: 'utf8' }),
    ])
    const commit = commitStdout.trim()
    const treeHash = treeStdout.trim()
    if (!commit || !treeHash) {
      throw new Error('empty git identity')
    }
    return { commit, treeHash }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'unknown git error'
    throw new GradingEvalUsageError(
      `Unable to resolve candidate git commit/tree for provenance: ${message}`,
    )
  }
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
