import OpenAI from 'openai'
import { gradingEvalGeneratedResponseSchema, type GradingEvalCase, type GradingEvalOutputRow } from './grading-eval-contracts'
import { buildGradingPrompt } from '../grading/grading-prompt-builder'
import { calculateOverallBand } from '../grading/grading-band-scores'
import { createHash } from 'node:crypto'
import { IELTS_WRITING_FRAMEWORK_VERSION } from '../ielts-writing-framework/ielts-writing-framework'
import { createEvalConfigHash } from './eval-artifact-identity'

// Locked to production GRADING_MAX_COMPLETION_TOKENS (12000) in grading-openai-runtime.ts.
// Must stay a plain base-10 integer literal because stamp-writing-framework-baseline.ts
// extracts it from git show via regex.
export const GRADING_EVAL_MAX_COMPLETION_TOKENS = 12000

export interface CallGradingModelOptions {
  evalCase: GradingEvalCase
  maxAttempts: number
  model: string
  openai: OpenAI
  repeatIndex: number
  systemSuffix?: string
  baselineArtifactHash?: string
}

export async function callGradingModel(options: CallGradingModelOptions): Promise<GradingEvalOutputRow> {
  const { system, user } = buildGradingPrompt(
    options.evalCase.task,
    options.evalCase.type,
    options.evalCase.question,
    options.evalCase.essay,
  )
  const effectiveSystem = options.systemSuffix ? `${system}\n\n${options.systemSuffix}` : system
  const startTime = Date.now()
  const promptHash = createHash('sha256').update(`${system}\n${user}`).digest('hex')
  const generationConfigHash = createEvalConfigHash({
    maxAttempts: options.maxAttempts,
    maxCompletionTokens: GRADING_EVAL_MAX_COMPLETION_TOKENS,
    model: options.model,
    responseFormat: 'json_object',
    surface: 'grading',
  })
  let attemptCount = 0

  for (let attempt = 1; attempt <= options.maxAttempts; attempt += 1) {
    attemptCount = attempt

    try {
      const response = await options.openai.chat.completions.create({
        model: options.model,
        messages: [
          { role: 'system', content: effectiveSystem },
          { role: 'user', content: user },
        ],
        response_format: { type: 'json_object' },
        max_completion_tokens: GRADING_EVAL_MAX_COMPLETION_TOKENS,
      })

      const choice = response.choices[0]
      const rawOutput = choice?.message?.content ?? ''
      return parseModelOutput({
        attemptCount,
        caseId: options.evalCase.id,
        completionTokens: response.usage?.completion_tokens ?? 0,
        finishReason: choice?.finish_reason ?? null,
        latencyMs: Date.now() - startTime,
        model: options.model,
        promptTokens: response.usage?.prompt_tokens ?? 0,
        rawOutput,
        repeatIndex: options.repeatIndex,
        totalTokens: response.usage?.total_tokens ?? 0,
        promptHash,
        baselineArtifactHash: options.baselineArtifactHash,
        generationConfigHash,
      })
    } catch (error) {
      if (!isRetryableProviderError(error) || attempt === options.maxAttempts) {
        return createFailureRow({
          attemptCount,
          caseId: options.evalCase.id,
          errorMessage: getErrorMessage(error),
          latencyMs: Date.now() - startTime,
          model: options.model,
          repeatIndex: options.repeatIndex,
          promptHash,
          baselineArtifactHash: options.baselineArtifactHash,
          generationConfigHash,
        })
      }
      // Back off on 429/TPM and transient provider errors before the next attempt.
      await new Promise((resolve) => setTimeout(resolve, Math.min(20_000, 2_500 * attempt)))
    }
  }

  return createFailureRow({
    attemptCount,
    caseId: options.evalCase.id,
    errorMessage: 'Provider call did not return a response.',
    latencyMs: Date.now() - startTime,
    model: options.model,
    repeatIndex: options.repeatIndex,
    promptHash,
    baselineArtifactHash: options.baselineArtifactHash,
    generationConfigHash,
  })
}

interface ParseModelOutputOptions {
  attemptCount: number
  caseId: string
  completionTokens: number
  finishReason: string | null
  latencyMs: number
  model: string
  promptTokens: number
  rawOutput: string
  repeatIndex: number
  totalTokens: number
  promptHash: string
  baselineArtifactHash?: string
  generationConfigHash: string
}

function parseModelOutput(options: ParseModelOutputOptions): GradingEvalOutputRow {
  let parsed: unknown

  try {
    parsed = JSON.parse(options.rawOutput)
  } catch {
    return {
      metadata: {
        ...createBaseMetadata(options),
        parseSuccess: false,
        schemaSuccess: false,
        failureType: 'parse',
        errorMessage: 'Model response was not valid JSON.',
      },
      rawOutput: options.rawOutput,
    }
  }

  const validated = gradingEvalGeneratedResponseSchema.safeParse(parsed)
  if (!validated.success) {
    const issues = validated.error.issues
      .slice(0, 5)
      .map((issue) => `${issue.path.join('.') || '<root>'}: ${issue.message}`)
      .join('; ')

    return {
      metadata: {
        ...createBaseMetadata(options),
        parseSuccess: true,
        schemaSuccess: false,
        failureType: 'schema',
        errorMessage: `Model response schema invalid: ${issues}`,
      },
      rawOutput: options.rawOutput,
    }
  }

  return {
    metadata: {
      ...createBaseMetadata(options),
      parseSuccess: true,
      schemaSuccess: true,
    },
    rawOutput: options.rawOutput,
    parsedOutput: {
      ...validated.data,
      overallBand: calculateOverallBand({
        taskResponse: validated.data.taskResponse.band,
        coherenceCohesion: validated.data.coherenceCohesion.band,
        lexicalResource: validated.data.lexicalResource.band,
        grammaticalRange: validated.data.grammaticalRange.band,
      }),
    },
  }
}

function createBaseMetadata(options: ParseModelOutputOptions) {
  return {
    caseId: options.caseId,
    surface: 'grading' as const,
    model: options.model,
    repeatIndex: options.repeatIndex,
    attemptCount: options.attemptCount,
    latencyMs: options.latencyMs,
    promptTokens: options.promptTokens,
    completionTokens: options.completionTokens,
    totalTokens: options.totalTokens,
    finishReason: options.finishReason,
    frameworkVersion: IELTS_WRITING_FRAMEWORK_VERSION,
    promptHash: options.promptHash,
    ...(options.baselineArtifactHash ? { baselineArtifactHash: options.baselineArtifactHash } : {}),
    generationConfigHash: options.generationConfigHash,
  }
}

function createFailureRow(options: {
  attemptCount: number
  caseId: string
  errorMessage: string
  latencyMs: number
  model: string
  repeatIndex: number
  promptHash: string
  baselineArtifactHash?: string
  generationConfigHash: string
}): GradingEvalOutputRow {
  return {
    metadata: {
      caseId: options.caseId,
      surface: 'grading',
      model: options.model,
      repeatIndex: options.repeatIndex,
      attemptCount: Math.max(options.attemptCount, 1),
      latencyMs: options.latencyMs,
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      finishReason: null,
      parseSuccess: false,
      schemaSuccess: false,
      failureType: 'provider',
      errorMessage: options.errorMessage,
      frameworkVersion: IELTS_WRITING_FRAMEWORK_VERSION,
      promptHash: options.promptHash,
      ...(options.baselineArtifactHash ? { baselineArtifactHash: options.baselineArtifactHash } : {}),
      generationConfigHash: options.generationConfigHash,
    },
  }
}

function isRetryableProviderError(error: unknown): boolean {
  return error instanceof OpenAI.APIConnectionTimeoutError ||
    error instanceof OpenAI.APIConnectionError ||
    (error instanceof OpenAI.APIError &&
      error.status !== undefined &&
      (error.status === 429 || error.status >= 500))
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'unknown provider error'
}
