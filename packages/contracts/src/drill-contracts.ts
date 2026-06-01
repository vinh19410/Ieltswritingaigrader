import { z } from 'zod'

export const drillTypeSchema = z.enum(['mcq', 'fill_blank', 'error_correction'])
export type DrillType = z.infer<typeof drillTypeSchema>

export const drillDifficultySchema = z.number().int().min(1).max(5)

export const drillQuestionSchema = z.object({
  _id: z.string().optional(),
  type: drillTypeSchema,
  category: z.string(),
  difficulty: drillDifficultySchema,
  prompt: z.string(),
  context: z.string().optional(),
  options: z.array(z.string()).optional(),
  correctAnswer: z.string(),
  explanation: z.string(),
  sourceUserId: z.string().optional(),
  sourceSubmissionId: z.string().optional(),
  isPublic: z.boolean().default(true),
  createdAt: z.coerce.date().optional(),
})
export type DrillQuestion = z.infer<typeof drillQuestionSchema>

export const drillAnswerRequestSchema = z.object({
  answer: z.string().min(1),
  timeTakenMs: z.number().int().min(0).optional(),
})
export type DrillAnswerRequest = z.infer<typeof drillAnswerRequestSchema>

export const drillAnswerResponseSchema = z.object({
  isCorrect: z.boolean(),
  correctAnswer: z.string(),
  explanation: z.string(),
  xpEarned: z.number().int().min(0),
  newBadges: z.array(z.object({
    id: z.string(),
    name: z.string(),
    description: z.string(),
    icon: z.string(),
  })).default([]),
})
export type DrillAnswerResponse = z.infer<typeof drillAnswerResponseSchema>

export const drillProgressSchema = z.object({
  userId: z.string(),
  questionId: z.string(),
  attempts: z.number().int().min(0).default(0),
  correctCount: z.number().int().min(0).default(0),
  easeFactor: z.number().default(2.5),
  interval: z.number().int().default(0),
  repetitions: z.number().int().default(0),
  nextReviewAt: z.coerce.date().optional(),
  mastered: z.boolean().default(false),
  lastAttemptAt: z.coerce.date().optional(),
})
export type DrillProgress = z.infer<typeof drillProgressSchema>

export const drillBadgeSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  icon: z.string(),
  earnedAt: z.coerce.date(),
})
export type DrillBadge = z.infer<typeof drillBadgeSchema>

export const drillUserStatsSchema = z.object({
  userId: z.string(),
  xp: z.number().int().min(0).default(0),
  level: z.number().int().min(0).default(0),
  currentStreak: z.number().int().min(0).default(0),
  longestStreak: z.number().int().min(0).default(0),
  lastDrillDate: z.coerce.date().optional(),
  badges: z.array(drillBadgeSchema).default([]),
  categoryMastery: z.record(z.string(), z.number().min(0).max(100)).default({}),
  totalDrillsCompleted: z.number().int().min(0).default(0),
  lastGenerationAt: z.coerce.date().optional(),
  generationCountThisHour: z.number().int().min(0).default(0),
})
export type DrillUserStats = z.infer<typeof drillUserStatsSchema>

export const drillLeaderboardEntrySchema = z.object({
  userId: z.string(),
  displayName: z.string(),
  avatarUrl: z.string().optional(),
  xp: z.number().int().min(0),
  level: z.number().int().min(0),
  currentStreak: z.number().int().min(0),
})
export type DrillLeaderboardEntry = z.infer<typeof drillLeaderboardEntrySchema>

export const generateDrillsRequestSchema = z.object({
  errors: z.array(z.object({
    category: z.string(),
    count: z.number().int().min(0),
    examples: z.array(z.object({
      text: z.string(),
      correction: z.string(),
      explanation: z.string(),
    })),
  })).min(1),
  difficulty: drillDifficultySchema.default(3),
  submissionId: z.string().optional(),
})
export type GenerateDrillsRequest = z.infer<typeof generateDrillsRequestSchema>

export const generateDrillsResponseSchema = z.object({
  questions: z.array(drillQuestionSchema),
  generatedCount: z.number().int().min(0),
})
export type GenerateDrillsResponse = z.infer<typeof generateDrillsResponseSchema>
