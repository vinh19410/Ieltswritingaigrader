// USD per 1M tokens. Cached-input rates are not modelled here (computeCost only sees
// promptTokens + completionTokens); cached input is $0.01/1M for gpt-6-luna and $0.02/1M for gpt-5.6-luna.
export const MODEL_PRICING: Record<string, { input: number; output: number }> = {
  'gpt-4o-mini': { input: 0.15, output: 0.60 },
  'gpt-5.4-mini': { input: 0.75, output: 4.50 },
  // Retained so historical ai_usage_logs rows keep accurate cost attribution and rollback stays priced.
  'gpt-5.6-luna': { input: 0.20, output: 1.20 },
  // Current model of every AI text feature (OPENAI_MODEL). OpenAI GPT-6 Luna published rates:
  // $0.10/1M input, $0.50/1M output; cached input $0.01/1M is not modelled since
  // computeCost only sees promptTokens + completionTokens.
  'gpt-6-luna': { input: 0.10, output: 0.50 },
  // No longer called. Kept so that past ai_usage_logs rows of learning content and
  // text rewrites keep their cost. Off-peak miss rates (2026-08-16); peak UTC 01–04
  // and 06–10 was $0.44 / $1.32.
  'deepseek-v4-flash': { input: 0.22, output: 0.66 },
};

export function computeCost(model: string, promptTokens: number, completionTokens: number): number {
  const pricing = MODEL_PRICING[model];
  if (!pricing) return 0;
  return (promptTokens * pricing.input + completionTokens * pricing.output) / 1_000_000;
}
