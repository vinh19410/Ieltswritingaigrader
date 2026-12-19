import { z } from 'zod'
import { overviewContainsSpecificFigures } from '../ielts-writing-framework/ielts-writing-overview-figure-lint.js'

export const VISUAL_INVENTORY_SCHEMA_VERSION = '2026-08-18-v1'
export const MISSING_TASK1_VISUAL_MESSAGE = 'Missing or invalid Task 1 visual'

const GENERIC_LABELS = new Set([
  'building',
  'area',
  'place',
  'feature',
  'location',
  'structure',
  'item',
  'thing',
  'object',
  'region',
  'facility',
  'zone',
])

const featureSchema = z.object({
  label: z.string().trim().min(1),
  position: z.string().trim().min(1).optional(),
  timePoint: z.string().trim().min(1).optional(),
  from: z.string().trim().min(1).optional(),
  to: z.string().trim().min(1).optional(),
  change: z.enum(['appear', 'disappear', 'convert', 'unchanged']),
})

const modelInventorySchema = z.object({
  visualType: z.enum(['no-change', 'changes-over-time', 'map', 'process']),
  features: z.array(featureSchema),
  notes: z.string().trim().min(1).optional(),
})

export type VisualInventoryFeature = z.infer<typeof featureSchema>
export type VisualInventoryType = z.infer<typeof modelInventorySchema>['visualType']

export interface Task1VisualInventory {
  visualType: VisualInventoryType
  features: VisualInventoryFeature[]
  notes?: string
  imageContentHash: string
  imageUrl: string
  generatedAt: Date
  version: string
}

export interface Task1InventoryQuestion {
  task: string
  imageUrl?: string
  visualInventory?: Task1VisualInventory
}

export type VisualInventoryParseResult =
  | { ok: true; value: z.infer<typeof modelInventorySchema> }
  | { ok: false; issues: string[] }

export function canonicalImageUrl(value: string | undefined): string | undefined {
  if (!value) return undefined
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:') return undefined
    return url.toString()
  } catch {
    return undefined
  }
}

function isGenericLabel(label: string): boolean {
  return GENERIC_LABELS.has(label.trim().toLowerCase())
}

export function parseVisualInventoryModelOutput(text: string): VisualInventoryParseResult {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return { ok: false, issues: ['invalid_json'] }
  }

  const result = modelInventorySchema.safeParse(parsed)
  if (!result.success) {
    return { ok: false, issues: ['invalid_json'] }
  }

  if (result.data.features.length === 0) {
    return { ok: false, issues: ['empty_features'] }
  }
  if (result.data.features.every((feature) => isGenericLabel(feature.label))) {
    return { ok: false, issues: ['generic_features'] }
  }
  if (result.data.notes && overviewContainsSpecificFigures(result.data.notes)) {
    return { ok: false, issues: ['invented_figures'] }
  }

  return { ok: true, value: result.data }
}

export function hasMatchingTask1VisualStamp(
  doc: Task1InventoryQuestion,
  surfaceHash: string | undefined,
): boolean {
  return isCurrentTask1VisualInventory(doc)
    && typeof surfaceHash === 'string'
    && surfaceHash.length > 0
    && surfaceHash === doc.visualInventory?.imageContentHash
}

export function isCurrentTask1VisualInventory(doc: Task1InventoryQuestion): boolean {
  if (doc.task !== 'task1') return false
  const inventory = doc.visualInventory
  if (!inventory) return false
  if (inventory.version !== VISUAL_INVENTORY_SCHEMA_VERSION) return false
  if (!inventory.imageContentHash) return false
  const questionUrl = canonicalImageUrl(doc.imageUrl)
  const inventoryUrl = canonicalImageUrl(inventory.imageUrl)
  if (!questionUrl || !inventoryUrl || questionUrl !== inventoryUrl) return false
  if (inventory.features.length === 0) return false
  if (inventory.features.every((feature) => isGenericLabel(feature.label))) return false
  return true
}

/** Prompt payload: features + type + notes. Hash/url/version stay off the model input. */
export function serializeVisualInventoryForPrompt(inventory: Task1VisualInventory): string {
  return JSON.stringify({
    visualType: inventory.visualType,
    features: inventory.features,
    ...(inventory.notes ? { notes: inventory.notes } : {}),
  })
}
