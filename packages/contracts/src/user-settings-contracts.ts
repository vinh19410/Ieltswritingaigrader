import { z } from 'zod';

export const userSettingsSchema = z.object({
  targetBand: z.number().min(4).max(9).multipleOf(0.5).nullable(),
  currentBand: z.number().min(4).max(9).multipleOf(0.5).nullable(),
  onboardingCompleted: z.boolean(),
  /** Opt-in: email a PDF grading report after each grade. Default false for every user. */
  emailGradingPdf: z.boolean(),
  /** Tracks whether the one-time "Enable auto-email" prompt has been shown/dismissed. */
  emailGradingPdfPromptSeen: z.boolean(),
});

export const updateUserSettingsRequestSchema = z.object({
  targetBand: z.number().min(4).max(9).multipleOf(0.5).nullable().optional(),
  currentBand: z.number().min(4).max(9).multipleOf(0.5).nullable().optional(),
  emailGradingPdf: z.boolean().optional(),
  emailGradingPdfPromptSeen: z.boolean().optional(),
});

export type UserSettings = z.infer<typeof userSettingsSchema>;
export type UpdateUserSettingsRequest = z.infer<typeof updateUserSettingsRequestSchema>;
