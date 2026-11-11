import { resolve } from 'node:path'
import { resolveSharedOpenAiModel } from '../grading/grading-openai-runtime'
import { normalizeProviderBaseUrl } from './eval-artifact-identity'

export class GradingEvalUsageError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'GradingEvalUsageError'
  }
}

export interface GradingEvalArgs {
  allowUnsafeOutput: boolean
  baselineRunsPath?: string
  concurrency: number
  dryRun: boolean
  inputPath: string
  judgeModel?: string
  limit?: number
  maxAttempts: number
  modelNames: string[]
  outputPath: string
  providerBaseUrl?: string
  repeat: number
}

const DEFAULT_OUTPUT_DIR = 'src/grading-evals/output'
const BOOLEAN_FLAGS = new Set(['allow-unsafe-output', 'dry-run'])
const VALUE_FLAGS = new Set([
  'baseline-runs',
  'concurrency',
  'input',
  'judge-model',
  'limit',
  'max-attempts',
  'models',
  'output',
  'provider-base-url',
  'repeat',
])

export function parseGradingEvalArgs(
  rawArgs: string[],
  env: NodeJS.ProcessEnv = process.env,
  now = new Date(),
): GradingEvalArgs {
  const args = rawArgs[0] === '--' ? rawArgs.slice(1) : rawArgs
  const parsed = new Map<string, string | boolean>()

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index]
    if (!arg.startsWith('--')) {
      throw new GradingEvalUsageError(`Unexpected argument: ${arg}`)
    }

    const flag = arg.slice(2)
    if (BOOLEAN_FLAGS.has(flag)) {
      parsed.set(flag, true)
      continue
    }

    if (!VALUE_FLAGS.has(flag)) {
      throw new GradingEvalUsageError(`Unknown option: ${arg}`)
    }

    const value = args[index + 1]
    if (!value || value.startsWith('--')) {
      throw new GradingEvalUsageError(`Missing value for ${arg}`)
    }

    parsed.set(flag, value)
    index += 1
  }

  const inputPath = getString(parsed, 'input')
  if (!inputPath) throw new GradingEvalUsageError('Missing required --input <file>')

  const cliModels = getString(parsed, 'models')
  const envEvalModels = env.OPENAI_EVAL_MODELS?.trim() || undefined
  const sharedModel = resolveSharedOpenAiModel({
    get: <T = string>(key: string) => env[key] as T | undefined,
  })
  const modelNames = splitCsv(cliModels ?? envEvalModels ?? sharedModel)
  if (modelNames.length === 0) throw new GradingEvalUsageError('At least one model is required')

  return {
    allowUnsafeOutput: parsed.get('allow-unsafe-output') === true,
    ...(getString(parsed, 'baseline-runs') && { baselineRunsPath: getString(parsed, 'baseline-runs') }),
    concurrency: parsePositiveInt(getString(parsed, 'concurrency') ?? env.OPENAI_EVAL_CONCURRENCY, 'concurrency', 2),
    dryRun: parsed.get('dry-run') === true,
    inputPath,
    ...(getString(parsed, 'judge-model') && { judgeModel: getString(parsed, 'judge-model') }),
    ...(getOptionalPositiveInt(parsed, 'limit') !== undefined && { limit: getOptionalPositiveInt(parsed, 'limit') }),
    maxAttempts: parsePositiveInt(getString(parsed, 'max-attempts') ?? env.OPENAI_EVAL_MAX_ATTEMPTS, 'max-attempts', 2),
    modelNames,
    outputPath: getString(parsed, 'output') ?? createDefaultOutputPath(now),
    ...(getString(parsed, 'provider-base-url') && {
      providerBaseUrl: normalizeProviderBaseUrl(getString(parsed, 'provider-base-url') as string),
    }),
    repeat: parsePositiveInt(getString(parsed, 'repeat'), 'repeat', 1),
  }
}

function getString(parsed: Map<string, string | boolean>, key: string): string | undefined {
  const value = parsed.get(key)
  return typeof value === 'string' ? value : undefined
}

function splitCsv(value: string): string[] {
  return value.split(',').map((item) => item.trim()).filter(Boolean)
}

function parsePositiveInt(value: string | undefined, label: string, fallback: number): number {
  if (value === undefined) return fallback
  const parsed = Number(value)
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new GradingEvalUsageError(`--${label} must be a positive integer`)
  }
  return parsed
}

function getOptionalPositiveInt(
  parsed: Map<string, string | boolean>,
  key: string,
): number | undefined {
  const value = getString(parsed, key)
  if (value === undefined) return undefined
  return parsePositiveInt(value, key, 1)
}

function createDefaultOutputPath(now: Date): string {
  const timestamp = now.toISOString().replace(/[-:]/g, '').replace(/\..+$/u, '')
  return resolve(DEFAULT_OUTPUT_DIR, `grading-eval-${timestamp}.jsonl`)
}
