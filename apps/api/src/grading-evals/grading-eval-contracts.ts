import { z } from 'zod'
import {
  essayTypeSchema,
  generatedGradingResponseSchema,
} from '@writebuddy/contracts'

export const gradingEvalBandSchema = z
  .number()
  .min(4)
  .max(9)
  .refine((value) => Number.isInteger(value * 2), 'Band must be in 0.5 increments')

export const gradingEvalTargetSchema = z.object({
  overallBand: gradingEvalBandSchema,
  taskResponse: gradingEvalBandSchema,
  coherenceCohesion: gradingEvalBandSchema,
  lexicalResource: gradingEvalBandSchema,
  grammaticalRange: gradingEvalBandSchema,
})

export const gradingEvalCaseSchema = z.object({
  id: z.string().min(1).regex(/^[a-z0-9][a-z0-9-]*$/u),
  task: z.enum(['task1', 'task2']),
  type: essayTypeSchema,
  question: z.string().min(1).max(2000),
  essay: z.string().min(1).max(5000),
  target: gradingEvalTargetSchema,
  teacherNotes: z.string().optional(),
  expectedIssueTags: z.array(z.string().min(1)).optional(),
}).strict()

export const gradingEvalCaseListSchema = z.union([
  z.array(gradingEvalCaseSchema),
  z.object({ cases: z.array(gradingEvalCaseSchema) }).strict(),
]).transform((value) => Array.isArray(value) ? value : value.cases)

export const gradingEvalGeneratedResponseSchema = generatedGradingResponseSchema

export const gradingEvalModelOutputSchema = generatedGradingResponseSchema.extend({
  overallBand: gradingEvalBandSchema,
})

export const gradingEvalOutputMetadataSchema = z.object({
  caseId: z.string().min(1),
  model: z.string().min(1),
  repeatIndex: z.number().int().min(0),
  attemptCount: z.number().int().min(1),
  latencyMs: z.number().int().min(0),
  promptTokens: z.number().int().min(0),
  completionTokens: z.number().int().min(0),
  totalTokens: z.number().int().min(0),
  finishReason: z.string().nullable(),
  parseSuccess: z.boolean(),
  schemaSuccess: z.boolean(),
  failureType: z.enum(['provider', 'parse', 'schema']).optional(),
  errorMessage: z.string().optional(),
}).strict()

export const gradingEvalOutputRowSchema = z.object({
  metadata: gradingEvalOutputMetadataSchema,
  rawOutput: z.string().optional(),
  parsedOutput: gradingEvalModelOutputSchema.optional(),
}).strict()

export type GradingEvalTarget = z.infer<typeof gradingEvalTargetSchema>
export type GradingEvalCase = z.infer<typeof gradingEvalCaseSchema>
export type GradingEvalModelOutput = z.infer<typeof gradingEvalModelOutputSchema>
export type GradingEvalOutputMetadata = z.infer<typeof gradingEvalOutputMetadataSchema>
export type GradingEvalOutputRow = z.infer<typeof gradingEvalOutputRowSchema>
