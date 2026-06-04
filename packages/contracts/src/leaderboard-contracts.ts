import { z } from 'zod'

export const leaderboardTabSchema = z.enum(['highest_band', 'most_improved', 'most_active'])
export type LeaderboardTab = z.infer<typeof leaderboardTabSchema>

export const leaderboardPeriodSchema = z.enum(['weekly', 'monthly', 'all_time'])
export type LeaderboardPeriod = z.infer<typeof leaderboardPeriodSchema>

export const leaderboardTaskSchema = z.enum(['all', 'task1', 'task2'])
export type LeaderboardTask = z.infer<typeof leaderboardTaskSchema>

export const leaderboardQuerySchema = z.object({
  tab: leaderboardTabSchema.default('highest_band'),
  period: leaderboardPeriodSchema.default('monthly'),
  task: leaderboardTaskSchema.default('all'),
  limit: z.coerce.number().int().min(1).max(20).default(20),
  skip: z.coerce.number().int().min(0).max(200).default(0),
})
export type LeaderboardQuery = z.infer<typeof leaderboardQuerySchema>

export const leaderboardEntrySchema = z.object({
  rank: z.number().int().min(1),
  userId: z.string(),
  displayName: z.string(),
  avatarUrl: z.string().nullable(),
  value: z.number(),
  totalSubmissions: z.number().int(),
})
export type LeaderboardEntry = z.infer<typeof leaderboardEntrySchema>

export const leaderboardResponseSchema = z.object({
  entries: z.array(leaderboardEntrySchema),
  currentUser: leaderboardEntrySchema.nullable(),
  total: z.number().int(),
})
export type LeaderboardResponse = z.infer<typeof leaderboardResponseSchema>
