import { z } from 'zod';

export const entryTestRequestSchema = z.object({
  content: z.string().min(50).max(2000),
});

export const entryTestResponseSchema = z.object({
  estimatedBand: z.number().min(4).max(9).multipleOf(0.5),
  feedback: z.string(),
});

export const completeOnboardingRequestSchema = z.object({
  currentBand: z.number().min(4).max(9).multipleOf(0.5),
  targetBand: z.number().min(4).max(9).multipleOf(0.5),
  source: z.enum(['manual', 'entry-test']),
}).refine(d => d.targetBand > d.currentBand, {
  message: 'Target band must be higher than current band',
  path: ['targetBand'],
});

export const onboardingStatusSchema = z.object({
  completed: z.boolean(),
  currentBand: z.number().nullable(),
  targetBand: z.number().nullable(),
});

export type EntryTestRequest = z.infer<typeof entryTestRequestSchema>;
export type EntryTestResponse = z.infer<typeof entryTestResponseSchema>;
export type CompleteOnboardingRequest = z.infer<typeof completeOnboardingRequestSchema>;
export type OnboardingStatus = z.infer<typeof onboardingStatusSchema>;
