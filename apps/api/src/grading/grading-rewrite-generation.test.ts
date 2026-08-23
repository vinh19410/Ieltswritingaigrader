import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { ObjectId } from 'mongodb'
import type { EssaySubmission } from '@writebuddy/contracts'
import {
  generateValidatedGradingRewrite,
  REWRITE_WALL_BUDGET_MS,
  RewriteWallBudgetExceededError,
  withTimeout,
} from './grading-rewrite-generation'

const ESSAY: EssaySubmission = {
  content: 'Advertising shapes purchasing decisions.',
  question: 'Discuss the effect of advertising.',
  task: 'task2',
  type: 'discussion',
}

const ESSAY_TASK1: EssaySubmission = {
  content: 'The chart shows changes.',
  question: 'Compare the chart.',
  task: 'task1',
  type: 'line graph',
}

function makeSequentialClock(values: number[]): () => number {
  let index = 0
  return () => {
    const value = values[Math.min(index, values.length - 1)]
    index += 1
    return value
  }
}

function makeUsageLogService() {
  const logs: Record<string, unknown>[] = []
  return {
    logs,
    async logUsageAsync(params: Record<string, unknown>) {
      logs.push(params)
    },
  }
}

function makeOpenAiStub(contents: (string | Error)[]) {
  const calls: Record<string, unknown>[] = []
  return {
    calls,
    chat: {
      completions: {
        async create(payload: Record<string, unknown>) {
          calls.push(payload)
          const next = contents.shift()
          if (next instanceof Error) throw next
          return {
            choices: [{ message: { content: next ?? '' } }],
            usage: { prompt_tokens: 1, completion_tokens: 2, total_tokens: 3 },
          }
        },
      },
    },
  }
}

describe('withTimeout', () => {
  it('resolves normally when the promise settles before the deadline', async () => {
    const value = await withTimeout(Promise.resolve('ok'), 1000, () => new Error('unused'))
    assert.equal(value, 'ok')
  })

  it('rejects with the supplied error when the promise does not settle before the deadline', async () => {
    const neverSettles = new Promise((resolve) => setTimeout(() => resolve('too-late'), 200))

    await assert.rejects(
      () => withTimeout(neverSettles, 10, () => new RewriteWallBudgetExceededError()),
      (error: unknown) => {
        assert.ok(error instanceof RewriteWallBudgetExceededError)
        return true
      },
    )
  })
})

describe('generateValidatedGradingRewrite token budget and wall-clock timeout', () => {
  it('sends the reasoning-headroom completion budget to OpenAI', async () => {
    const openai = makeOpenAiStub([validRewritePayload()])
    const usageLog = makeUsageLogService()

    await generateValidatedGradingRewrite({
      aiUsageLogService: usageLog as never,
      essayId: new ObjectId(),
      essaySubmission: ESSAY,
      model: 'gpt-4o-mini',
      openai: openai as never,
      originalBands: null,
      rewriteSource: { sourceCompleteness: 'text_only' },
      userId: 'user-1',
    })

    assert.equal(openai.calls[0]?.max_completion_tokens, 12000)
  })

  it('sends official DeepSeek params (max_tokens + thinking disabled + string content) for text rewrites on api.deepseek.com', async () => {
    const openai = makeOpenAiStub([validRewritePayload()])
    const usageLog = makeUsageLogService()

    await generateValidatedGradingRewrite({
      aiUsageLogService: usageLog as never,
      essayId: new ObjectId(),
      essaySubmission: ESSAY,
      model: 'deepseek-v4-flash',
      openai: openai as never,
      originalBands: null,
      providerBaseURL: 'https://api.deepseek.com',
      rewriteSource: { sourceCompleteness: 'text_only' },
      userId: 'user-1',
    })

    const payload = openai.calls[0] as Record<string, unknown>
    assert.equal(payload.max_tokens, 12000)
    assert.deepEqual(payload.thinking, { type: 'disabled' })
    assert.equal(payload.max_completion_tokens, undefined)
    const messages = payload.messages as Array<{ role: string; content: unknown }>
    assert.equal(typeof messages[1]?.content, 'string', 'official host must receive string content')
    assert.equal(usageLog.logs[0]?.model, 'deepseek-v4-flash')
  })

  it('sends vision params (max_completion_tokens + image_url) for verified_visual sources', async () => {
    const openai = makeOpenAiStub([validTask1RewritePayload()])
    const usageLog = makeUsageLogService()

    await generateValidatedGradingRewrite({
      aiUsageLogService: usageLog as never,
      essayId: new ObjectId(),
      essaySubmission: ESSAY_TASK1,
      model: 'gpt-5.6-luna',
      openai: openai as never,
      originalBands: null,
      rewriteSource: {
        sourceCompleteness: 'verified_visual',
        imageUrl: 'data:image/png;base64,AAAABbCc',
      },
      userId: 'user-1',
    })

    const payload = openai.calls[0] as Record<string, unknown>
    assert.equal(payload.max_completion_tokens, 12000)
    assert.equal(payload.max_tokens, undefined)
    assert.equal(payload.thinking, undefined)
    const messages = payload.messages as Array<{ role: string; content: Array<{ type: string }> | string }>
    const userContent = messages[1]?.content
    assert.ok(Array.isArray(userContent), 'visual path must send content parts')
    assert.ok(userContent.some((part) => part.type === 'image_url'))
  })

  it('logs a stable failureCode per attempt when both attempts fail validation', async () => {
    const openai = makeOpenAiStub(['not valid json', 'still not valid json'])
    const usageLog = makeUsageLogService()

    await assert.rejects(() =>
      generateValidatedGradingRewrite({
        aiUsageLogService: usageLog as never,
        essayId: new ObjectId(),
        essaySubmission: ESSAY,
        model: 'gpt-4o-mini',
        openai: openai as never,
        originalBands: null,
        rewriteSource: { sourceCompleteness: 'text_only' },
        userId: 'user-1',
      }));

    assert.equal(usageLog.logs.length, 2)
    assert.equal(usageLog.logs[0]?.attemptKind, 'initial')
    assert.equal(usageLog.logs[0]?.failureCode, 'invalid_json')
    assert.equal(usageLog.logs[0]?.success, false)
    assert.equal(usageLog.logs[1]?.attemptKind, 'repair')
    assert.equal(usageLog.logs[1]?.failureCode, 'invalid_json')
  })

  it('skips the repair OpenAI call and logs a timeout failureCode once the 90s wall budget is exhausted', async () => {
    const openai = makeOpenAiStub(['not valid json', validRewritePayload()])
    const usageLog = makeUsageLogService()
    // startedAt=0, remaining-check for 'initial'=0 (proceeds), remaining-check for 'repair'=budget+5000 (already exhausted).
    const now = makeSequentialClock([0, 0, REWRITE_WALL_BUDGET_MS + 5000])

    await assert.rejects(
      () => generateValidatedGradingRewrite({
        aiUsageLogService: usageLog as never,
        essayId: new ObjectId(),
        essaySubmission: ESSAY,
        model: 'gpt-4o-mini',
        openai: openai as never,
        originalBands: null,
        rewriteSource: { sourceCompleteness: 'text_only' },
        userId: 'user-1',
        now,
      }),
      (error: unknown) => {
        assert.ok(error instanceof Error)
        return true
      },
    )

    assert.equal(openai.calls.length, 1, 'repair attempt must not call OpenAI once budget is exhausted')
    assert.equal(usageLog.logs.length, 2)
    assert.equal(usageLog.logs[1]?.attemptKind, 'repair')
    assert.equal(usageLog.logs[1]?.validationOutcome, 'provider_error')
    assert.equal(usageLog.logs[1]?.failureCode, 'timeout')
  })

  it('races an in-flight OpenAI call against the remaining wall budget and reports timeout', async () => {
    const slowCreate = {
      calls: [] as Record<string, unknown>[],
      chat: {
        completions: {
          create(payload: Record<string, unknown>) {
            slowCreate.calls.push(payload)
            return new Promise(() => {
              // Never resolves — withTimeout must still bound this call by the remaining budget.
            })
          },
        },
      },
    }
    const usageLog = makeUsageLogService()
    // startedAt=0, remaining-check for 'initial'=budget-20ms, so withTimeout bounds the never-resolving call to ~20ms.
    const now = makeSequentialClock([0, REWRITE_WALL_BUDGET_MS - 20])

    await assert.rejects(
      () => generateValidatedGradingRewrite({
        aiUsageLogService: usageLog as never,
        essayId: new ObjectId(),
        essaySubmission: ESSAY,
        model: 'gpt-4o-mini',
        openai: slowCreate as never,
        originalBands: null,
        rewriteSource: { sourceCompleteness: 'text_only' },
        userId: 'user-1',
        now,
      }),
      (error: unknown) => {
        assert.ok(error instanceof Error)
        return true
      },
    )

    assert.equal(usageLog.logs[0]?.failureCode, 'timeout')
  })
})

function paddedSentence(core: string, wordCount: number): string {
  const words = core.split(/\s+/u)
  return `${[...words, ...Array.from({ length: Math.max(0, wordCount - words.length) }, () => 'carefully')].join(' ')}.`
}

/** Framework-valid Task 1 payload (introduction/overview/body1/body2 roles) so a single vision call succeeds. */
function validTask1RewritePayload(): string {
  const paragraphs = [
    {
      role: 'introduction',
      content: paddedSentence('The chart shows shape purchasing decisions while readers pay attention to category changes', 30),
    },
    {
      role: 'overview',
      content: `${paddedSentence('Brand loyalty recorded the largest share', 15)} ${paddedSentence('Product awareness remained the smallest measure', 15)}`,
    },
    {
      role: 'body1',
      content: paddedSentence('Celebrity endorsements buying habits and emotional appeal moved together', 45),
    },
    {
      role: 'body2',
      content: paddedSentence('Social trends thoughtful consumption and consumer priorities changed gradually', 45),
    },
  ]
  const wordCount = paragraphs.map(({ content }) => content).join(' ').split(/\s+/u).length

  return JSON.stringify({
    paragraphs,
    // Every phrase must appear in the paragraph text above — the framework
    // rejects collocations the rewritten essay does not actually contain.
    topicCollocations: [
      'shape purchasing decisions',
      'pay attention to',
      'celebrity endorsements',
      'brand loyalty',
      'product awareness',
      'buying habits',
      'emotional appeal',
      'social trends',
      'thoughtful consumption',
      'consumer priorities',
    ].map((phrase) => ({ phrase, phonetic: `/${phrase}/`, meaningVi: 'nghia ngan' })),
    upgradedBands: {
      taskResponse: 7,
      coherenceCohesion: 7,
      lexicalResource: 7,
      grammaticalRange: 7,
    },
    wordCount,
  })
}

/** Framework-valid Task 2 payload (250-300 words, correct sentence counts) so a single call succeeds. */
function validRewritePayload(): string {
  const paragraphs = [
    {
      role: 'introduction',
      content: `${paddedSentence('Modern advertising can shape purchasing decisions', 20)} ${paddedSentence('Its influence deserves balanced analysis', 20)}`,
    },
    {
      role: 'body1',
      content: [
        paddedSentence('Consumers pay attention to persuasive messages', 18),
        paddedSentence('Celebrity endorsements can create trust', 18),
        paddedSentence('Repeated exposure can strengthen brand loyalty', 18),
        paddedSentence('Clear campaigns improve product awareness', 18),
        paddedSentence('These mechanisms gradually change buying habits', 18),
      ].join(' '),
    },
    {
      role: 'body2',
      content: [
        paddedSentence('Advertising often relies on emotional appeal', 18),
        paddedSentence('Shared messages can reinforce social trends', 18),
        paddedSentence('Media literacy encourages thoughtful consumption', 18),
        paddedSentence('Informed buyers can reassess consumer priorities', 18),
        paddedSentence('This awareness limits impulsive decisions', 18),
      ].join(' '),
    },
    {
      role: 'conclusion',
      content: `${paddedSentence('Advertising therefore has substantial influence', 15)} ${paddedSentence('Consumers should respond with informed judgement', 15)}`,
    },
  ]
  const wordCount = paragraphs.map(({ content }) => content).join(' ').split(/\s+/u).length

  return JSON.stringify({
    paragraphs,
    topicCollocations: [
      'purchasing decisions',
      'pay attention to',
      'strengthen brand loyalty',
      'product awareness',
      'emotional appeal',
      'buying habits',
      'social trends',
      'thoughtful consumption',
      'consumer priorities',
      'impulsive decisions',
    ].map((phrase) => ({ phrase, phonetic: `/${phrase}/`, meaningVi: 'nghia ngan' })),
    upgradedBands: {
      taskResponse: 7,
      coherenceCohesion: 7,
      lexicalResource: 7,
      grammaticalRange: 7,
    },
    wordCount,
  })
}
