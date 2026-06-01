import { z } from 'zod';

export const userSettingsSchema = z.object({
  targetBand: z.number().min(4).max(9).multipleOf(0.5).nullable(),
});

export const updateUserSettingsRequestSchema = z.object({
  targetBand: z.number().min(4).max(9).multipleOf(0.5).nullable(),
});

export type UserSettings = z.infer<typeof userSettingsSchema>;
export type UpdateUserSettingsRequest = z.infer<typeof updateUserSettingsRequestSchema>;
