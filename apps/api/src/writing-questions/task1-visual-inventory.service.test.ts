import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { ObjectId } from 'mongodb'
import { MISSING_TASK1_VISUAL_MESSAGE, VISUAL_INVENTORY_SCHEMA_VERSION } from './task1-visual-inventory'
import { Task1VisualInventoryService } from './task1-visual-inventory.service'

const IMAGE_URL = 'https://cms.youpass.vn/map.png'
const HASH_A = 'hash-a'
const HASH_B = 'hash-b'

function testConfig(overrides: Record<string, string | undefined> = {}) {
  const values: Record<string, string | undefined> = {
    OPENAI_API_KEY: 'test-key',
    OPENAI_MODEL_TASK1: 'task1-vision',
    ...overrides,
  }
  return { get: (key: string) => values[key] }
}

function makeQuestion(overrides: Record<string, unknown> = {}) {
  return {
    _id: new ObjectId(),
    task: 'task1',
    imageUrl: IMAGE_URL,
    ...overrides,
  }
}

function validModelJson(label = 'ancient temple') {
  return JSON.stringify({
    visualType: 'map',
    features: [{ label, change: 'unchanged' }],
  })
}

function makeService(options?: {
  matchedCount?: number
  latestDoc?: Record<string, unknown> | null
}) {
  const logs: Array<Record<string, unknown>> = []
  const collection = {
    updateFilter: undefined as unknown,
    updatePayload: undefined as unknown,
    updateCalls: 0,
    async updateOne(filter: unknown, payload: unknown) {
      this.updateCalls += 1
      this.updateFilter = filter
      this.updatePayload = payload
      return { matchedCount: options?.matchedCount ?? 1 }
    },
    async findOne() {
      return options?.latestDoc ?? null
    },
  }
  const service = new Task1VisualInventoryService(
    { collection: () => collection } as never,
    testConfig() as never,
    { logUsageAsync: async (entry: Record<string, unknown>) => { logs.push(entry) } } as never,
  )
  return { service, collection, logs }
}

describe('Task1VisualInventoryService', () => {
  it('rejects Task 2', async () => {
    const { service } = makeService()
    await assert.rejects(
      () => service.getOrGenerate(makeQuestion({ task: 'task2' }) as never),
      /only available for task1/,
    )
  })

  it('throws fail-closed when the allowlist rejects the host', async () => {
    const { service, collection } = makeService()
    service.resolveVisualContent = async () => undefined
    await assert.rejects(
      () => service.getOrGenerate(makeQuestion({ imageUrl: 'https://evil.example/map.png' }) as never),
      { message: MISSING_TASK1_VISUAL_MESSAGE },
    )
    assert.equal(collection.updateCalls, 0)
  })

  it('reuses a hash+version match without a vision call', async () => {
    const { service, collection, logs } = makeService()
    let visionCalls = 0
    service.resolveVisualContent = async () => ({
      contentHash: HASH_A,
      dataUrl: 'data:image/png;base64,aa',
      url: IMAGE_URL,
    })
    service['openai'].chat.completions.create = (async () => {
      visionCalls += 1
      return { choices: [{ message: { content: validModelJson() } }] }
    }) as never

    const cached = {
      visualType: 'map' as const,
      features: [{ label: 'ancient temple', change: 'unchanged' as const }],
      imageContentHash: HASH_A,
      imageUrl: IMAGE_URL,
      generatedAt: new Date('2026-08-01T00:00:00.000Z'),
      version: VISUAL_INVENTORY_SCHEMA_VERSION,
    }
    const result = await service.getOrGenerate(makeQuestion({ visualInventory: cached }) as never)
    assert.equal(result, cached)
    assert.equal(visionCalls, 0)
    assert.equal(collection.updateCalls, 0)
    assert.equal(logs.length, 0)
  })

  it('updates the persisted URL when bytes match but the canonical URL changed', async () => {
    const { service, collection } = makeService()
    let visionCalls = 0
    service.resolveVisualContent = async () => ({
      contentHash: HASH_A,
      dataUrl: 'data:image/png;base64,aa',
      url: 'https://cdn.example.com/map.png',
    })
    service['openai'].chat.completions.create = (async () => {
      visionCalls += 1
      return { choices: [{ message: { content: validModelJson() } }] }
    }) as never

    const cached = {
      visualType: 'map' as const,
      features: [{ label: 'ancient temple', change: 'unchanged' as const }],
      imageContentHash: HASH_A,
      imageUrl: IMAGE_URL,
      generatedAt: new Date('2026-08-01T00:00:00.000Z'),
      version: VISUAL_INVENTORY_SCHEMA_VERSION,
    }
    const result = await service.getOrGenerate(makeQuestion({ visualInventory: cached }) as never)
    assert.equal(visionCalls, 0)
    assert.equal(result.imageUrl, 'https://cdn.example.com/map.png')
    assert.equal(result.imageContentHash, HASH_A)
    assert.equal(collection.updateCalls, 1)
  })

  it('re-visions when the same URL yields new bytes', async () => {
    const { service, collection, logs } = makeService()
    service.resolveVisualContent = async () => ({
      contentHash: HASH_B,
      dataUrl: 'data:image/png;base64,bb',
      url: IMAGE_URL,
    })
    service['openai'].chat.completions.create = (async () => ({
      choices: [{ message: { content: validModelJson('stadium') } }],
      usage: { prompt_tokens: 10, completion_tokens: 4, total_tokens: 14 },
    })) as never

    const stale = {
      visualType: 'map' as const,
      features: [{ label: 'warehouse', change: 'unchanged' as const }],
      imageContentHash: HASH_A,
      imageUrl: IMAGE_URL,
      generatedAt: new Date('2026-08-01T00:00:00.000Z'),
      version: VISUAL_INVENTORY_SCHEMA_VERSION,
    }
    const result = await service.getOrGenerate(makeQuestion({ visualInventory: stale }) as never)
    assert.equal(result.imageContentHash, HASH_B)
    assert.equal(result.features[0]?.label, 'stadium')
    assert.equal(collection.updateCalls, 1)
    const payload = collection.updatePayload as { $set: { visualInventory: { imageContentHash: string } } }
    assert.equal(payload.$set.visualInventory.imageContentHash, HASH_B)
    assert.equal('$unset' in (collection.updatePayload as object), false)
    assert.equal(logs[0]?.type, 'task1_visual_inventory')
    assert.equal(logs[0]?.model, 'task1-vision')
    assert.equal(logs[0]?.success, true)
  })

  it('does not persist empty or generic features after one repair', async () => {
    const { service, collection } = makeService()
    service.resolveVisualContent = async () => ({
      contentHash: HASH_A,
      dataUrl: 'data:image/png;base64,aa',
      url: IMAGE_URL,
    })
    let calls = 0
    service['openai'].chat.completions.create = (async () => {
      calls += 1
      return {
        choices: [{
          message: {
            content: JSON.stringify({
              visualType: 'map',
              features: [{ label: 'building', change: 'unchanged' }],
            }),
          },
        }],
      }
    }) as never

    await assert.rejects(
      () => service.getOrGenerate(makeQuestion() as never),
      /structurally invalid/,
    )
    assert.equal(calls, 2)
    assert.equal(collection.updateCalls, 0)
  })

  it('returns the other writer inventory when CAS misses', async () => {
    const winner = {
      visualType: 'map' as const,
      features: [{ label: 'palace', change: 'unchanged' as const }],
      imageContentHash: HASH_A,
      imageUrl: IMAGE_URL,
      generatedAt: new Date('2026-08-18T00:00:00.000Z'),
      version: VISUAL_INVENTORY_SCHEMA_VERSION,
    }
    const { service } = makeService({
      matchedCount: 0,
      latestDoc: { task: 'task1', imageUrl: IMAGE_URL, visualInventory: winner },
    })
    service.resolveVisualContent = async () => ({
      contentHash: HASH_A,
      dataUrl: 'data:image/png;base64,aa',
      url: IMAGE_URL,
    })
    service['openai'].chat.completions.create = (async () => ({
      choices: [{ message: { content: validModelJson('toilet') } }],
    })) as never

    const result = await service.getOrGenerate(makeQuestion() as never)
    assert.equal(result.features[0]?.label, 'palace')
  })
})

describe('Task1VisualInventoryService constructor credentials', () => {
  function rawConfig(values: Record<string, string | undefined>) {
    return {
      get<T = string>(key: string): T | undefined {
        return values[key] as T | undefined
      },
    }
  }

  function constructInventoryService(values: Record<string, string | undefined>) {
    return new Task1VisualInventoryService(
      { collection: () => ({}) } as never,
      rawConfig(values) as never,
      { logUsageAsync: async () => undefined } as never,
    )
  }

  it('throws at boot when OPENAI_API_KEY is missing, empty, or whitespace-only', () => {
    for (const rawKey of [undefined, '', '   ']) {
      assert.throws(
        () => constructInventoryService({ OPENAI_API_KEY: rawKey }),
        /OPENAI_API_KEY environment variable is required/,
      )
    }
  })

  it('trims padded OPENAI_API_KEY and OPENAI_BASE_URL while preserving model and client budget', () => {
    const defaultModelService = constructInventoryService({
      OPENAI_API_KEY: '  sk-test-key  ',
      OPENAI_BASE_URL: '  https://gateway.example.com/v1  ',
    })
    assert.equal(defaultModelService['openai'].apiKey, 'sk-test-key')
    assert.equal(defaultModelService['openai'].baseURL, 'https://gateway.example.com/v1')
    assert.equal(defaultModelService['openai'].timeout, 120_000)
    assert.equal(defaultModelService['openai'].maxRetries, 1)
    assert.equal(defaultModelService['model'], 'gpt-6-luna')

    const customModelService = constructInventoryService({
      OPENAI_API_KEY: 'sk-test-key',
      OPENAI_MODEL_TASK1: '  task1-custom-model  ',
    })
    assert.equal(customModelService['model'], 'task1-custom-model')
  })

  it('resolves unset, empty, and whitespace-only OPENAI_BASE_URL to official OpenAI even when ambient process.env.OPENAI_BASE_URL is set', () => {
    const previousBaseUrl = process.env.OPENAI_BASE_URL
    process.env.OPENAI_BASE_URL = 'https://ambient-proxy.example.com/v1'
    try {
      for (const rawBaseUrl of [undefined, '', '   ']) {
        const service = constructInventoryService({
          OPENAI_API_KEY: 'sk-test-key',
          OPENAI_BASE_URL: rawBaseUrl,
        })
        assert.equal(service['openai'].baseURL, 'https://api.openai.com/v1')
      }
    } finally {
      if (previousBaseUrl === undefined) {
        delete process.env.OPENAI_BASE_URL
      } else {
        process.env.OPENAI_BASE_URL = previousBaseUrl
      }
    }
  })
})
