import { readFile } from 'node:fs/promises'
import {
  gradingEvalCaseListSchema,
  type GradingEvalCase,
} from './grading-eval-contracts'

export class GradingEvalCaseLoadError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'GradingEvalCaseLoadError'
  }
}

export async function loadGradingEvalCases(inputPath: string): Promise<GradingEvalCase[]> {
  const fileContent = await readFile(inputPath, 'utf8').catch((error: unknown) => {
    throw new GradingEvalCaseLoadError(`Unable to read eval input: ${getErrorMessage(error)}`)
  })

  const json = parseJson(fileContent)
  const parsed = gradingEvalCaseListSchema.safeParse(json)

  if (!parsed.success) {
    const issues = parsed.error.issues
      .slice(0, 8)
      .map((issue) => `${issue.path.join('.') || '<root>'}: ${issue.message}`)
      .join('; ')
    throw new GradingEvalCaseLoadError(`Eval input schema invalid: ${issues}`)
  }

  assertUniqueCaseIds(parsed.data)
  return parsed.data
}

function parseJson(fileContent: string): unknown {
  try {
    return JSON.parse(fileContent)
  } catch {
    throw new GradingEvalCaseLoadError('Eval input is not valid JSON')
  }
}

function assertUniqueCaseIds(cases: GradingEvalCase[]): void {
  const seen = new Set<string>()
  const duplicates = new Set<string>()

  for (const evalCase of cases) {
    if (seen.has(evalCase.id)) duplicates.add(evalCase.id)
    seen.add(evalCase.id)
  }

  if (duplicates.size > 0) {
    throw new GradingEvalCaseLoadError(
      `Eval input contains duplicate case ids: ${Array.from(duplicates).join(', ')}`,
    )
  }
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'unknown error'
}
