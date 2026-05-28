export const MODEL_PRICING: Record<string, { input: number; output: number }> = {
  'gpt-5.4-mini': { input: 0.15, output: 0.60 },
};

export function computeCost(model: string, promptTokens: number, completionTokens: number): number {
  const pricing = MODEL_PRICING[model];
  if (!pricing) return 0;
  return (promptTokens * pricing.input + completionTokens * pricing.output) / 1_000_000;
}
