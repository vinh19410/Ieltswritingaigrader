// USD per 1M tokens. Cached-input rates are not modelled here (computeCost only sees
// prompt + completion tokens); gpt-5.6-luna's cached input is $0.02/1M if that is added later.
export const MODEL_PRICING: Record<string, { input: number; output: number }> = {
  'gpt-4o-mini': { input: 0.15, output: 0.60 },
  'gpt-5.4-mini': { input: 0.75, output: 4.50 },
  // Current grading model (OPENAI_MODEL). Source: OpenAI docs, gpt-5.6-luna.
  'gpt-5.6-luna': { input: 0.20, output: 1.20 },
  // Learning surfaces (guide / collocations / sample essay) + post-grade text
  // rewrites. Grading itself stays on OPENAI_MODEL. Official DeepSeek
  // V4 Flash off-peak miss rates (2026-08-16). Peak UTC 01–04 and 06–10 is
  // $0.44 / $1.32; cached input is not modelled here.
  'deepseek-v4-flash': { input: 0.22, output: 0.66 },
};

export function computeCost(model: string, promptTokens: number, completionTokens: number): number {
  const pricing = MODEL_PRICING[model];
  if (!pricing) return 0;
  return (promptTokens * pricing.input + completionTokens * pricing.output) / 1_000_000;
}
