import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { ObjectId } from 'mongodb'
import { GUIDE_SCHEMA_VERSION, type GuideSection } from '@writebuddy/contracts'
import { ValidatedWritingGenerationError } from '../ielts-writing-framework/validated-writing-generation'
import { WritingGuideService } from './writing-guide.service'

const VALID_SECTIONS: GuideSection[] = [
  { kind: 'intro', paraphraseHint: 'p', thesisHint: 't' },
  {
    kind: 'body',
    title: 'Body 1',
    topicSentence: 'ts',
    ideas: [{ idea: 'i', explain: 'e', example: 'ex', effect: 'ef' }],
    collocations: [],
  },
  {
    kind: 'body',
    title: 'Body 2',
    topicSentence: 'ts',
    ideas: [{ idea: 'i', explain: 'e', example: 'ex', effect: 'ef' }],
    collocations: [],
  },
  { kind: 'conclusion', summary: 's', restate: 'r' },
  { kind: 'paraphrasing', chains: [['a', 'b']] },
]

function makeDoc(overrides: Partial<{
  _id: ObjectId
  status: string
  task: string
  type?: string
  imageUrl?: string
  writingGuide?: { sections: GuideSection[]; generatedAt: Date; version?: string; visualContentHash?: string }
  visualInventory?: unknown
}> = {}) {
  return {
    _id: overrides._id ?? new ObjectId(),
    prompt: 'Discuss both views.',
    status: overrides.status ?? 'published',
    task: overrides.task ?? 'task2',
    title: 'Published prompt',
    type: overrides.type ?? 'discussion',
    ...(overrides.imageUrl !== undefined ? { imageUrl: overrides.imageUrl } : {}),
    ...(overrides.writingGuide !== undefined ? { writingGuide: overrides.writingGuide } : {}),
    ...(overrides.visualInventory !== undefined ? { visualInventory: overrides.visualInventory } : {}),
  }
}

function testConfig(overrides: Record<string, string | undefined> = {}) {
  const values: Record<string, string | undefined> = {
    OPENAI_API_KEY: 'test-key',
    ...overrides,
  }
  return { get: (key: string) => values[key] }
}

function makeService(
  docResolver: (filter: unknown) => Promise<any>,
  env: Record<string, string | undefined> = {},
) {
  const collection = {
    findFilter: undefined as unknown,
    updateOneFilter: undefined as unknown,
    updatePayload: undefined as unknown,
    async findOne(filter: unknown) {
      this.findFilter = filter
      return docResolver(filter)
    },
    async updateOne(filter: unknown, payload: unknown) {
      this.updateOneFilter = filter
      this.updatePayload = payload
      return { matchedCount: 1 }
    },
    find() {
      return { async toArray() { return [] as any[] } }
    },
  }
  const service = new WritingGuideService(
    { collection: () => collection } as never,
    testConfig(env) as never,
    { logUsage: () => {}, logUsageAsync: async () => {} } as never,
    {
      getOrGenerate: async (question: { imageUrl?: string }) => {
        if (!question.imageUrl) throw new Error('Missing or invalid Task 1 visual')
        return {
          visualType: 'no-change',
          features: [{ label: 'ancient temple', change: 'unchanged' }],
          imageContentHash: 'inv-hash',
          imageUrl: question.imageUrl,
          generatedAt: new Date('2026-08-18T00:00:00.000Z'),
          version: '2026-08-18-v1',
        }
      },
    } as never,
  )
  return { service, collection }
}

describe('WritingGuideService', () => {
  it('only loads guides for published questions', async () => {
    const questionId = new ObjectId()
    const generatedAt = new Date('2026-05-28T00:00:00.000Z')
    const { service, collection } = makeService(async () =>
      makeDoc({
        _id: questionId,
        writingGuide: {
          generatedAt,
          sections: VALID_SECTIONS,
          version: GUIDE_SCHEMA_VERSION,
        },
      }),
    )

    const result = await service.getOrGenerateGuide(questionId.toString())

    assert.deepEqual(collection.findFilter, {
      _id: questionId,
      status: 'published',
    })
    assert.equal(result?.questionId, questionId.toString())
    assert.equal(result?.generatedAt, generatedAt.toISOString())
    assert.equal(result?.version, GUIDE_SCHEMA_VERSION)
  })

  it('loads drafts when allowUnpublished is set (archived stays outside the filter)', async () => {
    const questionId = new ObjectId()
    const generatedAt = new Date('2026-05-28T00:00:00.000Z')
    const { service, collection } = makeService(async () =>
      makeDoc({
        _id: questionId,
        status: 'draft',
        writingGuide: { generatedAt, sections: VALID_SECTIONS, version: GUIDE_SCHEMA_VERSION },
      }),
    )

    const result = await service.getOrGenerateGuide(questionId.toString(), { allowUnpublished: true })
    assert.deepEqual(collection.findFilter, {
      _id: questionId,
      status: { $in: ['draft', 'published'] },
    })
    assert.equal(result?.questionId, questionId.toString())
  })

  it('regenerates a version-current cache whose sections fail the framework parse', async () => {
    const questionId = new ObjectId()
    const { service, collection } = makeService(async () =>
      makeDoc({
        _id: questionId,
        writingGuide: {
          generatedAt: new Date(),
          // Generic 1-section shape stamped with the current version: must
          // NOT be served and must fall through to generation.
          sections: [{ kind: 'generic', title: 'Plan', content: 'Analyze both sides.' }],
          version: GUIDE_SCHEMA_VERSION,
        },
      }),
    )

    // Generation throws in this test (no reachable OpenAI backend), proving
    // the dirty cache was neither served nor written back.
    await assert.rejects(() => service.getOrGenerateGuide(questionId.toString()))
    assert.equal(collection.updateOneFilter, undefined)
  })

  it('regenerates a version-current Task 2 cache missing the conclusion', async () => {
    const threePart = VALID_SECTIONS.filter((section) => section.kind !== 'conclusion')
    const questionId = new ObjectId()
    const { service, collection } = makeService(async () =>
      makeDoc({
        _id: questionId,
        writingGuide: {
          generatedAt: new Date(),
          sections: threePart,
          version: GUIDE_SCHEMA_VERSION,
        },
      }),
    )

    await assert.rejects(() => service.getOrGenerateGuide(questionId.toString()))
    assert.equal(collection.updateOneFilter, undefined)
  })

  it('regenerates a version-current cache whose sections echo the legacy template', async () => {
    const echoed: GuideSection[] = [
      { kind: 'intro', paraphraseHint: 'Đổi đề bằng 1 câu.', thesisHint: 'Nêu lập trường rõ trong 1 câu.' },
      {
        kind: 'body',
        title: 'Body 1',
        topicSentence: 'ts',
        ideas: [{ idea: 'i', explain: 'e', example: 'ex', effect: 'ef' }],
        collocations: [],
      },
      {
        kind: 'body',
        title: 'Body 2',
        topicSentence: 'ts',
        ideas: [{ idea: 'i', explain: 'e', example: 'ex', effect: 'ef' }],
        collocations: [],
      },
      { kind: 'conclusion', summary: 'Tóm 2 ý chính đã bàn.', restate: 'Khẳng định lại lập trường.' },
      { kind: 'paraphrasing', chains: [['Noise levels rise sharply', 'Concentration becomes difficult', 'Readers lose focus']] },
    ]
    const questionId = new ObjectId()
    const { service, collection } = makeService(async () =>
      makeDoc({
        _id: questionId,
        writingGuide: {
          generatedAt: new Date(),
          // Current-stamp echo cache: the parse-path echo gate must treat it
          // as stale so the next read regenerates instead of serving it.
          sections: echoed,
          version: GUIDE_SCHEMA_VERSION,
        },
      }),
    )

    // Generation throws here (no reachable OpenAI backend), proving the echo
    // cache was neither served nor written back.
    await assert.rejects(() => service.getOrGenerateGuide(questionId.toString()))
    assert.equal(collection.updateOneFilter, undefined)
  })

  it('treats a non-enum task casing as a cache miss that fails before any AI call', async () => {
    const threePart = VALID_SECTIONS.filter((section) => section.kind !== 'conclusion')
    const questionId = new ObjectId()
    const { service, collection } = makeService(async () =>
      makeDoc({
        _id: questionId,
        task: 'Task 2',
        writingGuide: {
          generatedAt: new Date(),
          sections: threePart,
          version: GUIDE_SCHEMA_VERSION,
        },
      }),
    )

    // The gate rejects the cache AND generation fails deterministically —
    // a non-enum task can never produce a gate-valid cache, so a paid
    // regeneration would loop forever on every read.
    await assert.rejects(
      () => service.getOrGenerateGuide(questionId.toString()),
      /unsupported task/u,
    )
    assert.equal(collection.updateOneFilter, undefined)
  })

  it('prewarmQuestion reports failed (not generated) for a non-enum task', async () => {
    const questionId = new ObjectId()
    const { service } = makeService(async () =>
      makeDoc({
        _id: questionId,
        task: 'Task 2',
        writingGuide: {
          generatedAt: new Date(),
          sections: VALID_SECTIONS,
          version: GUIDE_SCHEMA_VERSION,
        },
      }),
    )

    assert.equal(await service.prewarmQuestion(questionId.toString()), 'failed')
  })

  it('serves the cached Mongo bytes, keeping embedded collocation chips on a hit', async () => {
    const questionId = new ObjectId()
    const withChips = VALID_SECTIONS.map((section) =>
      section.kind === 'body'
        ? { ...section, collocations: [{ phrase: 'on balance', meaning: 'nhìn tổng thể' }] }
        : section,
    )
    const { service, collection } = makeService(async () =>
      makeDoc({
        _id: questionId,
        writingGuide: {
          generatedAt: new Date(),
          sections: withChips,
          version: GUIDE_SCHEMA_VERSION,
        },
      }),
    )

    const result = await service.getOrGenerateGuide(questionId.toString())

    // The parse inside the freshness gate strips collocations from its own
    // result; the served response must still carry the cached chips.
    const body = result?.sections.find((section) => section.kind === 'body')
    assert.ok(body && body.kind === 'body')
    assert.equal(body.collocations?.length, 1)
    assert.equal(collection.updateOneFilter, undefined)
  })

  it('returns cached guide when version matches', async () => {
    const questionId = new ObjectId()
    const { service, collection } = makeService(async () =>
      makeDoc({
        _id: questionId,
        writingGuide: {
          generatedAt: new Date(),
          sections: VALID_SECTIONS,
          version: GUIDE_SCHEMA_VERSION,
        },
      }),
    )

    const result = await service.getOrGenerateGuide(questionId.toString())

    // No updateOne call when serving from cache.
    assert.equal(collection.updateOneFilter, undefined)
    assert.equal(result?.version, GUIDE_SCHEMA_VERSION)
    assert.equal(result?.sections.length, 5)
  })

  it('does NOT return cache when version is missing (forces regen)', async () => {
    const questionId = new ObjectId()
    const { service, collection } = makeService(async () =>
      makeDoc({
        _id: questionId,
        writingGuide: {
          // Legacy doc with no version field — must trigger regen.
          generatedAt: new Date('2026-01-01'),
          sections: [{ kind: 'generic', title: 'old', content: 'old' }],
        },
      }),
    )

    // generateGuideSections will throw (no OpenAI key / client in this test),
    // proving we did NOT short-circuit on the stale cache.
    await assert.rejects(() => service.getOrGenerateGuide(questionId.toString()))
    // No cache write happened because generation failed.
    assert.equal(collection.updateOneFilter, undefined)
  })

  it('does NOT return cache when version is stale', async () => {
    const questionId = new ObjectId()
    const { service } = makeService(async () =>
      makeDoc({
        _id: questionId,
        writingGuide: {
          generatedAt: new Date('2026-01-01'),
          sections: VALID_SECTIONS,
          version: '2025-01-01-v0',
        },
      }),
    )

    await assert.rejects(() => service.getOrGenerateGuide(questionId.toString()))
  })

  it('prewarmQuestion returns cached when version matches', async () => {
    const questionId = new ObjectId()
    const { service, collection } = makeService(async () =>
      makeDoc({
        _id: questionId,
        writingGuide: {
          generatedAt: new Date(),
          sections: VALID_SECTIONS,
          version: GUIDE_SCHEMA_VERSION,
        },
      }),
    )

    const result = await service.prewarmQuestion(questionId.toString())
    assert.equal(result, 'cached')
    assert.equal(collection.updateOneFilter, undefined)
  })

  it('prewarmQuestion reports failed (not cached) for a version-current dirty cache', async () => {
    const questionId = new ObjectId()
    const { service } = makeService(async () =>
      makeDoc({
        _id: questionId,
        writingGuide: {
          generatedAt: new Date(),
          sections: [{ kind: 'generic', title: 'Plan', content: 'Analyze both sides.' }],
          version: GUIDE_SCHEMA_VERSION,
        },
      }),
    )

    // The dirty cache is a miss; generation fails (no reachable OpenAI
    // backend in this test) → 'failed', never 'cached'.
    assert.equal(await service.prewarmQuestion(questionId.toString()), 'failed')
  })

  it('prewarmQuestion reports failed for a version-current Task 2 cache missing the conclusion', async () => {
    const threePart = VALID_SECTIONS.filter((section) => section.kind !== 'conclusion')
    const questionId = new ObjectId()
    const { service } = makeService(async () =>
      makeDoc({
        _id: questionId,
        writingGuide: {
          generatedAt: new Date(),
          sections: threePart,
          version: GUIDE_SCHEMA_VERSION,
        },
      }),
    )

    assert.equal(await service.prewarmQuestion(questionId.toString()), 'failed')
  })

  it('prewarmQuestion returns failed for invalid id', async () => {
    const { service } = makeService(async () => null)
    const result = await service.prewarmQuestion('not-an-objectid')
    assert.equal(result, 'failed')
  })

  it('prewarmQuestion returns failed when question not found', async () => {
    const { service } = makeService(async () => null)
    const result = await service.prewarmQuestion(new ObjectId().toString())
    assert.equal(result, 'failed')
  })

  it('prewarmGuides dry-run inventories cached vs wouldGenerate', async () => {
    const cached = makeDoc({ writingGuide: { generatedAt: new Date(), sections: VALID_SECTIONS, version: GUIDE_SCHEMA_VERSION } })
    const stale = makeDoc({ writingGuide: { generatedAt: new Date(), sections: VALID_SECTIONS, version: 'old' } })
    const missing = makeDoc()
    const collection = {
      // mongodb's find() returns a cursor synchronously; toArray() is async.
      find() {
        return {
          async toArray() { return [cached, stale, missing] },
        }
      },
      async findOne() { return null },
      async updateOne() { return { matchedCount: 0 } },
    }
    const service = new WritingGuideService(
      { collection: () => collection } as never,
      testConfig() as never,
      { logUsage: () => {}, logUsageAsync: async () => {} } as never,
      { getOrGenerate: async () => { throw new Error('prewarm stub must not generate'); } } as never,
    )

    const summary = await service.prewarmGuides(false)
    assert.equal(summary.total, 3)
    assert.equal(summary.cached, 1)
    assert.equal(summary.wouldGenerate, 2)
    assert.equal(summary.generated, 0)
    // Dry-run never reports batch metadata.
    assert.equal(summary.batches, undefined)
  })

  it('prewarmGuides dry-run counts a version-current guide missing the conclusion as wouldGenerate', async () => {
    const threePart = VALID_SECTIONS.filter((section) => section.kind !== 'conclusion')
    const dirty = makeDoc({
      writingGuide: { generatedAt: new Date(), sections: threePart, version: GUIDE_SCHEMA_VERSION },
    })
    const collection = {
      find() {
        return { async toArray() { return [dirty] } }
      },
      async findOne() { return null },
      async updateOne() { return { matchedCount: 0 } },
    }
    const service = new WritingGuideService(
      { collection: () => collection } as never,
      testConfig() as never,
      { logUsage: () => {}, logUsageAsync: async () => {} } as never,
      { getOrGenerate: async () => { throw new Error('prewarm stub must not generate'); } } as never,
    )

    const summary = await service.prewarmGuides(false)
    assert.equal(summary.cached, 0)
    assert.equal(summary.wouldGenerate, 1)
  })

  it('prewarmGuides apply default (batchSize=1) processes sequentially', async () => {
    const docs = [
      makeDoc({ writingGuide: { generatedAt: new Date(), sections: VALID_SECTIONS, version: GUIDE_SCHEMA_VERSION } }),
      makeDoc(),
      makeDoc(),
    ]
    const collection = {
      find() { return { async toArray() { return docs } } },
      async findOne() { return null },
      async updateOne() { return { matchedCount: 1 } },
    }
    const service = new WritingGuideService(
      { collection: () => collection } as never,
      testConfig() as never,
      { logUsage: () => {}, logUsageAsync: async () => {} } as never,
      { getOrGenerate: async () => { throw new Error('prewarm stub must not generate'); } } as never,
    )
    // Stub prewarmQuestion so no real AI call happens: both stale docs "generate".
    const callOrder: string[] = []
    let counter = 0
    service.prewarmQuestion = async (id: string) => {
      callOrder.push(id)
      // Simulate tiny async yield so concurrency would interleave if present.
      await Promise.resolve()
      counter += 1
      return 'generated'
    }

    const summary = await service.prewarmGuides(true)
    assert.equal(summary.total, 3)
    assert.equal(summary.cached, 1)
    assert.equal(summary.generated, 2)
    assert.equal(summary.failed, 0)
    assert.equal(summary.batchSize, 1)
    assert.equal(summary.batches, 2) // 2 stale docs / batch 1 = 2 batches
    // Sequential: calls complete in order (no interleaving).
    assert.equal(callOrder.length, 2)
  })

  it('prewarmGuides apply with batchSize=2 runs concurrently and batches correctly', async () => {
    const docs = [
      makeDoc({ writingGuide: { generatedAt: new Date(), sections: VALID_SECTIONS, version: GUIDE_SCHEMA_VERSION } }),
      ...Array.from({ length: 5 }, () => makeDoc()), // 5 stale docs
    ]
    const collection = {
      find() { return { async toArray() { return docs } } },
      async findOne() { return null },
      async updateOne() { return { matchedCount: 1 } },
    }
    const service = new WritingGuideService(
      { collection: () => collection } as never,
      testConfig() as never,
      { logUsage: () => {}, logUsageAsync: async () => {} } as never,
      { getOrGenerate: async () => { throw new Error('prewarm stub must not generate'); } } as never,
    )
    // Track concurrency: at most batchSize=2 in flight at once.
    let inFlight = 0
    let maxInFlight = 0
    service.prewarmQuestion = async () => {
      inFlight += 1
      maxInFlight = Math.max(maxInFlight, inFlight)
      await Promise.resolve()
      inFlight -= 1
      return 'generated'
    }

    const summary = await service.prewarmGuides(true, undefined, { batchSize: 2, batchDelayMs: 0 })
    assert.equal(summary.total, 6)
    assert.equal(summary.cached, 1)
    assert.equal(summary.generated, 5)
    assert.equal(summary.batchSize, 2)
    // 5 stale docs / batch 2 = 3 batches (2 + 2 + 1).
    assert.equal(summary.batches, 3)
    // pLimit(2) caps concurrency at 2.
    assert.ok(maxInFlight <= 2, `maxInFlight ${maxInFlight} should be <= batchSize 2`)
    assert.ok(maxInFlight >= 2, `maxInFlight ${maxInFlight} should reach 2 (concurrent)`)
  })

  it('prewarmGuides apply reports failed when prewarmQuestion fails', async () => {
    const docs = [makeDoc(), makeDoc()]
    const collection = {
      find() { return { async toArray() { return docs } } },
      async findOne() { return null },
      async updateOne() { return { matchedCount: 1 } },
    }
    const service = new WritingGuideService(
      { collection: () => collection } as never,
      testConfig() as never,
      { logUsage: () => {}, logUsageAsync: async () => {} } as never,
      { getOrGenerate: async () => { throw new Error('prewarm stub must not generate'); } } as never,
    )
    service.prewarmQuestion = async () => 'failed'

    const summary = await service.prewarmGuides(true, undefined, { batchSize: 2 })
    assert.equal(summary.generated, 0)
    assert.equal(summary.failed, 2)
    assert.equal(summary.batchSize, 2)
  })
})

const ENGLISH_TASK1_SECTIONS: GuideSection[] = [
  { kind: 't1-introduction', paraphraseHint: 'Paraphrase the chart showing Australian new car sales in one sentence.' },
  { kind: 't1-overview', visualType: 'no-change', overviewHint: 'Write a qualitative overview of the main shares without quoting figures.' },
  { kind: 't1-body', title: 'Body 1', dataGrouping: 'Group the largest categories together in this paragraph.', comparisonFocus: 'Compare the highest share against the next largest brand.' },
  { kind: 't1-body', title: 'Body 2', dataGrouping: 'Group the remaining smaller brands in the second paragraph.', comparisonFocus: 'Compare the lowest shares and any similar proportions.' },
]

describe('WritingGuideService English cache vs generate-path', () => {
  function stubEnglishModel(service: WritingGuideService): void {
    ;(service as unknown as { openai: { chat: { completions: { create(): Promise<unknown> } } } }).openai = {
      chat: {
        completions: {
          create: async () => ({
            choices: [{
              message: { content: JSON.stringify({ sections: ENGLISH_TASK1_SECTIONS }) },
              finish_reason: 'stop',
            }],
            usage: { prompt_tokens: 1, completion_tokens: 2, total_tokens: 3 },
          }),
        },
      },
    }
  }

  it('serves a current-stamp English cache without writing', async () => {
    const questionId = new ObjectId()
    const generatedAt = new Date('2026-08-18T04:46:33.198Z')
    const { service, collection } = makeService(async () =>
      makeDoc({
        _id: questionId,
        task: 'task1',
        type: 'pie chart',
        writingGuide: {
          generatedAt,
          sections: ENGLISH_TASK1_SECTIONS,
          version: GUIDE_SCHEMA_VERSION,
          visualContentHash: 'inv-hash',
        },
        visualInventory: {
          visualType: 'no-change',
          features: [{ label: 'sales', change: 'unchanged' }],
          imageContentHash: 'inv-hash',
          imageUrl: 'https://cms.youpass.vn/chart.png',
          generatedAt,
          version: '2026-08-18-v1',
        },
        imageUrl: 'https://cms.youpass.vn/chart.png',
      }),
    )

    const result = await service.getOrGenerateGuide(questionId.toString())

    assert.equal(result?.version, GUIDE_SCHEMA_VERSION)
    assert.equal(result?.generatedAt, generatedAt.toISOString())
    assert.equal(collection.updateOneFilter, undefined)
  })

  it('does not persist when generate returns English twice', async () => {
    const questionId = new ObjectId()
    const { service, collection } = makeService(async () =>
      makeDoc({
        _id: questionId,
        task: 'task1',
        type: 'pie chart',
        imageUrl: 'https://cms.youpass.vn/chart.png',
      }),
    )
    stubEnglishModel(service)

    await assert.rejects(
      () => service.getOrGenerateGuide(questionId.toString()),
      (error: unknown) => {
        assert.ok(error instanceof ValidatedWritingGenerationError)
        assert.ok(error.issues.includes('not_vietnamese'))
        return true
      },
    )
    const payload = collection.updatePayload as { $set?: { writingGuide?: unknown } } | undefined
    assert.equal(payload?.$set?.writingGuide, undefined)
  })
})

describe('WritingGuideService Task 1 image input (fail-closed)', () => {
  const SCAFFOLD_RESPONSE = JSON.stringify({
    sections: [
      { kind: 't1-introduction', paraphraseHint: 'Paraphrase đề một câu.' },
      { kind: 't1-overview', visualType: 'no-change', overviewHint: 'Hai đặc điểm nổi bật.' },
      { kind: 't1-body', title: 'Body 1', dataGrouping: 'Nhóm lớn nhất.', comparisonFocus: 'So sánh đỉnh.' },
      { kind: 't1-body', title: 'Body 2', dataGrouping: 'Nhóm còn lại.', comparisonFocus: 'So sánh tương phản.' },
    ],
  })

  function stubModel(service: WritingGuideService): Array<Record<string, unknown>> {
    const requests: Array<Record<string, unknown>> = []
    ;(service as unknown as { openai: { chat: { completions: { create(value: Record<string, unknown>): Promise<unknown> } } } }).openai = {
      chat: {
        completions: {
          create: async (value: Record<string, unknown>) => {
            requests.push(value)
            return {
              choices: [{ message: { content: SCAFFOLD_RESPONSE }, finish_reason: 'stop' }],
              usage: { prompt_tokens: 1, completion_tokens: 2, total_tokens: 3 },
            }
          },
        },
      },
    }
    return requests
  }

  it('sends visual-inventory text and no image_url when the doc has a valid image URL', async () => {
    const questionId = new ObjectId()
    const { service, collection } = makeService(async () =>
      makeDoc({ _id: questionId, task: 'task1', type: 'bar chart', imageUrl: 'https://cms.youpass.vn/chart.png' }),
    )
    const requests = stubModel(service)

    const result = await service.getOrGenerateGuide(questionId.toString())

    assert.equal(result?.sections.length, 4)
    assert.equal(requests.length, 1)
    const payload = JSON.stringify(requests[0]?.messages)
    assert.doesNotMatch(payload, /"type":"image_url"/)
    assert.match(payload, /untrusted-visual-inventory/)
    const written = collection.updatePayload as { $set?: { writingGuide?: { visualContentHash?: string } } }
    assert.equal(written.$set?.writingGuide?.visualContentHash, 'inv-hash')
  })

  it('flattens Task 1 image_url on official DeepSeek host', async () => {
    const questionId = new ObjectId()
    const { service } = makeService(
      async () =>
        makeDoc({ _id: questionId, task: 'task1', type: 'bar chart', imageUrl: 'https://cms.youpass.vn/chart.png' }),
      {
        LEARNING_CONTENT_BASE_URL: 'https://api.deepseek.com',
        LEARNING_CONTENT_API_KEY: 'sk-deepseek',
      },
    )
    const requests = stubModel(service)

    const result = await service.getOrGenerateGuide(questionId.toString())

    assert.equal(result?.sections.length, 4)
    const request = requests[0]
    assert.doesNotMatch(JSON.stringify(request?.messages), /"type":"image_url"/)
    assert.match(JSON.stringify(request?.messages), /untrusted-visual-inventory/)
    assert.equal(request?.max_tokens, 12000)
    assert.equal(request?.max_completion_tokens, undefined)
    assert.deepEqual(request?.thinking, { type: 'disabled' })
    const messages = (request?.messages ?? []) as Array<{ content: unknown }>
    assert.equal(typeof messages[1]?.content, 'string')
  })

  it('throws when inventory generation fails for an invalid image', async () => {
    const questionId = new ObjectId()
    const { service } = makeService(async () =>
      makeDoc({ _id: questionId, task: 'task1', type: 'bar chart', imageUrl: 'http://private-host.example.com/chart.png' }),
    )
    service['visualInventoryService'].getOrGenerate = async () => {
      throw new Error('Missing or invalid Task 1 visual')
    }
    stubModel(service)

    await assert.rejects(
      () => service.getOrGenerateGuide(questionId.toString()),
      { message: 'Missing or invalid Task 1 visual' },
    )
  })

  it('misses a version-current Task 1 guide that has no visual stamp', async () => {
    const questionId = new ObjectId()
    const generatedAt = new Date('2026-08-18T00:00:00.000Z')
    const { service, collection } = makeService(async () =>
      makeDoc({
        _id: questionId,
        task: 'task1',
        type: 'bar chart',
        imageUrl: 'https://cms.youpass.vn/chart.png',
        writingGuide: {
          generatedAt,
          sections: [
            { kind: 't1-introduction', paraphraseHint: 'Paraphrase đề một câu.' },
            { kind: 't1-overview', visualType: 'no-change', overviewHint: 'Hai đặc điểm nổi bật.' },
            { kind: 't1-body', title: 'Body 1', dataGrouping: 'Nhóm lớn nhất.', comparisonFocus: 'So sánh đỉnh.' },
            { kind: 't1-body', title: 'Body 2', dataGrouping: 'Nhóm còn lại.', comparisonFocus: 'So sánh tương phản.' },
          ],
          version: GUIDE_SCHEMA_VERSION,
        },
      }),
    )
    stubModel(service)
    await service.getOrGenerateGuide(questionId.toString())
    assert.ok(collection.updatePayload, 'stamp-less current version must miss and persist')
  })

  it('throws when the doc has no image URL', async () => {
    const questionId = new ObjectId()
    const { service } = makeService(async () =>
      makeDoc({ _id: questionId, task: 'task1', type: 'bar chart' }),
    )
    stubModel(service)

    await assert.rejects(
      () => service.getOrGenerateGuide(questionId.toString()),
      { message: 'Missing or invalid Task 1 visual' },
    )
  })
})
