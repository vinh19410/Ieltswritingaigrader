import { readFile } from 'node:fs/promises'
import { dirname, isAbsolute, relative, resolve } from 'node:path'
import { type ZodIssue, type ZodType } from 'zod'
import {
  gradingEvalCaseListSchema,
  writingFrameworkEvalCaseListSchema,
  type GradingEvalCase,
  type WritingFrameworkEvalCase,
} from './grading-eval-contracts'

export class GradingEvalCaseLoadError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'GradingEvalCaseLoadError'
  }
}

export async function loadGradingEvalCases(inputPath: string): Promise<GradingEvalCase[]> {
  return loadEvalCases(inputPath, gradingEvalCaseListSchema)
}

export async function loadWritingFrameworkEvalCases(inputPath: string): Promise<WritingFrameworkEvalCase[]> {
  const cases = await loadEvalCases(inputPath, writingFrameworkEvalCaseListSchema)
  return Promise.all(cases.map((evalCase) => hydrateImageFixture(evalCase, inputPath)))
}

async function loadEvalCases<TCases extends Array<{ id: string }>>(
  inputPath: string,
  schema: ZodType<TCases>,
): Promise<TCases> {
  const parsed = schema.safeParse(parseJson(await readEvalFile(inputPath)))
  if (!parsed.success) {
    throw new GradingEvalCaseLoadError(`Eval input schema invalid: ${formatSchemaIssues(parsed.error.issues)}`)
  }

  assertUniqueCaseIds(parsed.data)
  return parsed.data
}

async function readEvalFile(inputPath: string): Promise<string> {
  return readFile(inputPath, 'utf8').catch((error: unknown) => {
    throw new GradingEvalCaseLoadError(`Unable to read eval input: ${getErrorMessage(error)}`)
  })
}

function parseJson(fileContent: string): unknown {
  try {
    return JSON.parse(fileContent)
  } catch {
    throw new GradingEvalCaseLoadError('Eval input is not valid JSON')
  }
}

function assertUniqueCaseIds(cases: Array<{ id: string }>): void {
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

function formatSchemaIssues(issues: ZodIssue[]): string {
  return issues
    .slice(0, 8)
    .map((issue) => `${issue.path.join('.') || '<root>'}: ${issue.message}`)
    .join('; ')
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'unknown error'
}

async function hydrateImageFixture(
  evalCase: WritingFrameworkEvalCase,
  inputPath: string,
): Promise<WritingFrameworkEvalCase> {
  if (!('imageFixture' in evalCase) || !evalCase.imageFixture) return evalCase
  if (evalCase.imageUrl) {
    throw new GradingEvalCaseLoadError(`${evalCase.id}: configure imageFixture or imageUrl, not both`)
  }

  const fixtureRoot = dirname(resolve(inputPath))
  const fixturePath = resolve(fixtureRoot, evalCase.imageFixture)
  const fixtureRelativePath = relative(fixtureRoot, fixturePath)
  if (isAbsolute(evalCase.imageFixture) || fixtureRelativePath.startsWith('..') || isAbsolute(fixtureRelativePath)) {
    throw new GradingEvalCaseLoadError(`${evalCase.id}: imageFixture must stay inside the eval fixture directory`)
  }

  const image = await readFile(fixturePath).catch((error: unknown) => {
    throw new GradingEvalCaseLoadError(`${evalCase.id}: unable to read imageFixture: ${getErrorMessage(error)}`)
  })
  if (image.byteLength > 5 * 1024 * 1024) {
    throw new GradingEvalCaseLoadError(`${evalCase.id}: imageFixture exceeds the 5 MiB limit`)
  }
  if (!isPng(image)) {
    throw new GradingEvalCaseLoadError(`${evalCase.id}: imageFixture must contain PNG bytes`)
  }

  return {
    ...evalCase,
    imageUrl: `data:image/png;base64,${image.toString('base64')}`,
  } as WritingFrameworkEvalCase
}

function isPng(buffer: Buffer): boolean {
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
  return buffer.length >= signature.length && signature.every((byte, index) => buffer[index] === byte)
}
