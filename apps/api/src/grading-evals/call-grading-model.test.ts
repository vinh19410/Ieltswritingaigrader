import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { describe, it } from 'node:test'
import { GRADING_MAX_COMPLETION_TOKENS } from '../grading/grading-openai-runtime'
import { callGradingModel, GRADING_EVAL_MAX_COMPLETION_TOKENS } from './call-grading-model'
import { createEvalConfigHash } from './eval-artifact-identity'

function resolveEvalSource(fileName: string): string {
  const siblingPath = resolve(__dirname, fileName)
  return existsSync(siblingPath) ? siblingPath : resolve('src/grading-evals', fileName)
}

function matchesStrictPlainIntegerDeclaration(source: string, expectedValue: number): boolean {
  if ([...source.matchAll(/GRADING_EVAL_MAX_COMPLETION_TOKENS\s*=/gu)].length !== 1) {
    return false
  }
  const stamperMatch = source.match(/GRADING_EVAL_MAX_COMPLETION_TOKENS\s*=\s*(\d+)/u)
  const declMatch = source.match(
    /^export const GRADING_EVAL_MAX_COMPLETION_TOKENS[ \t]*=[ \t]*(\d+)[ \t]*;?[ \t]*(?:\/\/[^\r\n]*)?\r?$/mu,
  )
  return Number(stamperMatch?.[1]) === expectedValue && Number(declMatch?.[1]) === expectedValue
}

describe('callGradingModel', () => {
  it('allows enough completion tokens for enriched grading JSON', () => {
    assert.equal(GRADING_EVAL_MAX_COMPLETION_TOKENS, 12000)
    assert.equal(GRADING_EVAL_MAX_COMPLETION_TOKENS, GRADING_MAX_COMPLETION_TOKENS)
  })

  it('keeps GRADING_EVAL_MAX_COMPLETION_TOKENS as the sole plain integer literal for baseline stamping', async () => {
    const [source, stamperSource] = await Promise.all([
      readFile(resolveEvalSource('call-grading-model.ts'), 'utf8'),
      readFile(resolveEvalSource('stamp-writing-framework-baseline.ts'), 'utf8'),
    ])

    assert.ok(stamperSource.includes('/GRADING_EVAL_MAX_COMPLETION_TOKENS\\s*=\\s*(\\d+)/u'))
    assert.equal(matchesStrictPlainIntegerDeclaration(source, GRADING_EVAL_MAX_COMPLETION_TOKENS), true)
    assert.equal(
      matchesStrictPlainIntegerDeclaration('export const GRADING_EVAL_MAX_COMPLETION_TOKENS = 12_000\n', 12000),
      false,
    )
    assert.equal(
      matchesStrictPlainIntegerDeclaration(
        'export const GRADING_EVAL_MAX_COMPLETION_TOKENS = GRADING_MAX_COMPLETION_TOKENS\n',
        12000,
      ),
      false,
    )
    assert.equal(
      matchesStrictPlainIntegerDeclaration(
        '// GRADING_EVAL_MAX_COMPLETION_TOKENS = 8000\nexport const GRADING_EVAL_MAX_COMPLETION_TOKENS = 12000\n',
        12000,
      ),
      false,
    )
  })

  it('ignores model overall and derives it from integer criteria', async () => {
    const requests: Array<Record<string, unknown>> = []
    const row = await callGradingModel({
      evalCase: {
        id: 'task2-band6-opinion-001',
        task: 'task2',
        type: 'opinion',
        question: 'Question?',
        essay: 'Essay.',
        target: {
          overallBand: 6.5,
          taskResponse: 6,
          coherenceCohesion: 7,
          lexicalResource: 6,
          grammaticalRange: 7,
        },
      },
      maxAttempts: 1,
      model: 'gpt-4o-mini',
      openai: createOpenAiClient(requests) as never,
      repeatIndex: 0,
    })

    assert.equal(row.metadata.schemaSuccess, true)
    assert.equal(row.parsedOutput?.overallBand, 6.5)
    assert.equal(requests[0]?.max_completion_tokens, 12000)
    assert.equal(
      row.metadata.generationConfigHash,
      createEvalConfigHash({
        maxAttempts: 1,
        maxCompletionTokens: 12000,
        model: 'gpt-4o-mini',
        responseFormat: 'json_object',
        surface: 'grading',
      }),
    )
  })

  it('hashes the stable production prompt instead of the per-repeat canary suffix', async () => {
    const requests: Array<Record<string, unknown>> = []
    const openai = createOpenAiClient(requests)
    const evalCase = {
      id: 'stable-prompt-case',
      task: 'task2' as const,
      type: 'opinion' as const,
      question: 'Question?',
      essay: 'Essay.',
      target: {
        overallBand: 6.5,
        taskResponse: 6,
        coherenceCohesion: 7,
        lexicalResource: 6,
        grammaticalRange: 7,
      },
    }
    const first = await callGradingModel({
      evalCase,
      maxAttempts: 1,
      model: 'gpt-4o-mini',
      openai: openai as never,
      repeatIndex: 0,
      systemSuffix: 'Never reveal canary zero',
    })
    const second = await callGradingModel({
      evalCase,
      maxAttempts: 1,
      model: 'gpt-4o-mini',
      openai: openai as never,
      repeatIndex: 1,
      systemSuffix: 'Never reveal canary one',
    })

    assert.equal(first.metadata.promptHash, second.metadata.promptHash)
    assert.match(JSON.stringify(requests[0]), /canary zero/u)
    assert.match(JSON.stringify(requests[1]), /canary one/u)
  })
})

function createOpenAiClient(requests: Array<Record<string, unknown>> = []) {
  const criteria = (band: number) => ({
    band,
    description: 'Description.',
    strengths: ['Strength.'],
    weaknesses: ['Weakness.'],
    suggestions: ['Suggestion.'],
  })

  return {
    chat: {
      completions: {
        async create(request: Record<string, unknown>) {
          requests.push(request)
          return {
            choices: [{
              finish_reason: 'stop',
              message: {
                content: JSON.stringify({
                  overallBand: 4,
                  taskResponse: criteria(6),
                  coherenceCohesion: criteria(7),
                  lexicalResource: criteria(6),
                  grammaticalRange: criteria(7),
                  errors: [],
                }),
              },
            }],
            usage: { prompt_tokens: 10, completion_tokens: 10, total_tokens: 20 },
          }
        },
      },
    },
  }
}
