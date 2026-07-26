import { z } from 'zod';

export const userSettingsSchema = z.object({
  targetBand: z.number().min(4).max(9).multipleOf(0.5).nullable(),
  currentBand: z.number().min(4).max(9).multipleOf(0.5).nullable(),
  onboardingCompleted: z.boolean(),
  /** Auto-send the grading report email after each grade. Default true for new/missing; stored false preserved. */
  emailGradingPdf: z.boolean(),
});

export const updateUserSettingsRequestSchema = z.object({
  targetBand: z.number().min(4).max(9).multipleOf(0.5).nullable().optional(),
  currentBand: z.number().min(4).max(9).multipleOf(0.5).nullable().optional(),
  emailGradingPdf: z.boolean().optional(),
});

export type UserSettings = z.infer<typeof userSettingsSchema>;
export type UpdateUserSettingsRequest = z.infer<typeof updateUserSettingsRequestSchema>;
