import { MODEL_PRICING } from '../ai-usage-log/model-pricing'

export function estimateGradingEvalCost(
  model: string,
  promptTokens: number,
  completionTokens: number,
  allowUnknownCost: boolean,
): number | null {
  const pricing = MODEL_PRICING[model]
  if (!pricing) {
    if (allowUnknownCost) return null
    throw new Error(`Missing model pricing for ${model}. Pass --allow-unknown-cost to score without cost metrics.`)
  }
  return (promptTokens * pricing.input + completionTokens * pricing.output) / 1_000_000
}

export function assertKnownGradingEvalModelPricing(
  model: string,
  allowUnknownCost: boolean,
): void {
  if (allowUnknownCost || MODEL_PRICING[model]) return
  throw new Error(`Missing model pricing for ${model}. Pass --allow-unknown-cost to score without cost metrics.`)
}
