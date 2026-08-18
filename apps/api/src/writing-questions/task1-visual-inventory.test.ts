import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  VISUAL_INVENTORY_SCHEMA_VERSION,
  canonicalImageUrl,
  isCurrentTask1VisualInventory,
  parseVisualInventoryModelOutput,
  serializeVisualInventoryForPrompt,
  type Task1VisualInventory,
} from './task1-visual-inventory'

const validBody = {
  visualType: 'map',
  features: [
    { label: 'ancient temple', change: 'unchanged' },
    { label: 'stadium', change: 'appear' },
  ],
  notes: 'The west side stays open to the sea.',
}

function inventory(overrides: Partial<Task1VisualInventory> = {}): Task1VisualInventory {
  return {
    visualType: 'map',
    features: [{ label: 'ancient temple', change: 'unchanged' }],
    imageContentHash: 'abc123',
    imageUrl: 'https://cms.youpass.vn/map.png',
    generatedAt: new Date('2026-08-18T00:00:00.000Z'),
    version: VISUAL_INVENTORY_SCHEMA_VERSION,
    ...overrides,
  }
}

describe('parseVisualInventoryModelOutput', () => {
  it('accepts a closed map inventory', () => {
    const result = parseVisualInventoryModelOutput(JSON.stringify(validBody))
    assert.equal(result.ok, true)
    if (result.ok) {
      assert.equal(result.value.visualType, 'map')
      assert.equal(result.value.features[0]?.label, 'ancient temple')
    }
  })

  it('rejects empty features', () => {
    const result = parseVisualInventoryModelOutput(JSON.stringify({
      visualType: 'map',
      features: [],
    }))
    assert.deepEqual(result, { ok: false, issues: ['empty_features'] })
  })

  it('rejects when every label is generic', () => {
    const result = parseVisualInventoryModelOutput(JSON.stringify({
      visualType: 'process',
      features: [
        { label: 'Building', change: 'unchanged' },
        { label: '  AREA  ', change: 'appear' },
      ],
    }))
    assert.deepEqual(result, { ok: false, issues: ['generic_features'] })
  })

  it('rejects notes that invent figures', () => {
    const result = parseVisualInventoryModelOutput(JSON.stringify({
      ...validBody,
      notes: 'Housing was 38 per cent of the total.',
    }))
    assert.deepEqual(result, { ok: false, issues: ['invented_figures'] })
  })

  it('rejects invalid json', () => {
    const result = parseVisualInventoryModelOutput('not-json')
    assert.deepEqual(result, { ok: false, issues: ['invalid_json'] })
  })
})

describe('isCurrentTask1VisualInventory', () => {
  it('is true when version, hash, and canonical URL match', () => {
    assert.equal(
      isCurrentTask1VisualInventory({
        task: 'task1',
        imageUrl: 'https://CMS.youpass.vn/map.png',
        visualInventory: inventory(),
      }),
      true,
    )
  })

  it('is false for Task 2 or missing hash', () => {
    assert.equal(isCurrentTask1VisualInventory({
      task: 'task2',
      imageUrl: 'https://cms.youpass.vn/map.png',
      visualInventory: inventory(),
    }), false)
    assert.equal(isCurrentTask1VisualInventory({
      task: 'task1',
      imageUrl: 'https://cms.youpass.vn/map.png',
      visualInventory: inventory({ imageContentHash: '' }),
    }), false)
  })
})

describe('canonicalImageUrl / serializeVisualInventoryForPrompt', () => {
  it('lowercases the host', () => {
    assert.equal(
      canonicalImageUrl('https://CMS.youpass.vn/map.png'),
      'https://cms.youpass.vn/map.png',
    )
  })

  it('omits hash and url from the prompt payload', () => {
    const text = serializeVisualInventoryForPrompt(inventory({ notes: 'west stays open' }))
    assert.doesNotMatch(text, /abc123/)
    assert.doesNotMatch(text, /cms\.youpass/)
    assert.match(text, /ancient temple/)
    assert.match(text, /west stays open/)
  })
})
