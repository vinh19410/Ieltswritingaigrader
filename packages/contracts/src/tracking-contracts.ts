import { z } from 'zod';

export const errorBreakdownItemSchema = z.object({
  category: z.string(),
  count: z.number(),
  percentage: z.number(),
  trend: z.enum(['up', 'down', 'stable']),
});

export const bandHistoryItemSchema = z.object({
  date: z.string(),
  band: z.number(),
});

export const criteriaProgressItemSchema = z.object({
  name: z.string(),
  submissions: z.array(z.object({
    date: z.string(),
    band: z.number(),
  })),
});

export const trackingProgressResponseSchema = z.object({
  overallBand: z.number().nullable(),
  bandImprovement: z.number(),
  totalSubmissions: z.number(),
  totalErrors: z.number(),
  errorReduction: z.number(),
  targetBand: z.number().nullable(),
  targetProgress: z.number(),
  errorBreakdown: z.array(errorBreakdownItemSchema),
  bandHistory: z.array(bandHistoryItemSchema),
  criteriaProgress: z.array(criteriaProgressItemSchema),
});

export type TrackingProgressResponse = z.infer<typeof trackingProgressResponseSchema>;
export type ErrorBreakdownItem = z.infer<typeof errorBreakdownItemSchema>;
export type BandHistoryItem = z.infer<typeof bandHistoryItemSchema>;
export type CriteriaProgressItem = z.infer<typeof criteriaProgressItemSchema>;
