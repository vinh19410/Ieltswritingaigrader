import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { callGradingModel, GRADING_EVAL_MAX_COMPLETION_TOKENS } from './call-grading-model'

describe('callGradingModel', () => {
  it('allows enough completion tokens for enriched grading JSON', () => {
    assert.equal(GRADING_EVAL_MAX_COMPLETION_TOKENS, 8000)
  })

  it('ignores model overall and derives it from integer criteria', async () => {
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
      openai: createOpenAiClient() as never,
      repeatIndex: 0,
    })

    assert.equal(row.metadata.schemaSuccess, true)
    assert.equal(row.parsedOutput?.overallBand, 6.5)
  })

  it('hashes the stable production prompt instead of the per-repeat canary suffix', async () => {
    const requests: unknown[] = []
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

function createOpenAiClient(requests: unknown[] = []) {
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
        async create(request: unknown) {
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
