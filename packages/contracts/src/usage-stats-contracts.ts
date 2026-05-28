import { z } from 'zod';

export const usageStatsQuerySchema = z.object({
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
  model: z.string().optional(),
});

export type UsageStatsQuery = z.infer<typeof usageStatsQuerySchema>;

export interface UsageStatEntry {
  date: string;
  model: string;
  callCount: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  estimatedCostUsd: number;
}

export interface UsageStatsTotals {
  callCount: number;
  totalTokens: number;
  estimatedCostUsd: number;
}

export interface UsageStatsResponse {
  stats: UsageStatEntry[];
  totals: UsageStatsTotals;
}
