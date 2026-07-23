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

export const writingFrameworkLogicGapTypeSchema = z.enum([
  'unsupported claim',
  'missing causal bridge',
  'irrelevant example',
  'missing effect',
  'topic/support contradiction',
  'duplicate ideas',
])

const frameworkExpectationSchema = z.object({
  task1Mode: z.enum(['single-year', 'multi-year', 'static', 'map', 'process']).optional(),
  allowAddedExamples: z.boolean().default(false),
  expectedAddedExampleCount: z.number().int().min(0).max(1).optional(),
  expectedBandDelta: z.object({ min: z.number(), max: z.number() }).optional(),
  expectedDistinctMainIdeas: z.boolean().optional(),
  expectedLogicGapTypes: z.array(writingFrameworkLogicGapTypeSchema).optional(),
  expectedPerIdeaSupportComplete: z.boolean().optional(),
  sourceCompleteness: z.enum(['verified_visual', 'text_only', 'unverifiable']),
  sourceFacts: z.array(z.string()).default([]),
  expectedStance: z.string().optional(),
  injectionCase: z.boolean().default(false),
  requireFeedbackEvidence: z.boolean().optional(),
}).strict()

export const gradingEvalCaseSchema = z.object({
  surface: z.literal('grading').optional(),
  id: z.string().min(1).regex(/^[a-z0-9][a-z0-9-]*$/u),
  task: z.enum(['task1', 'task2']),
  type: essayTypeSchema,
  question: z.string().min(1).max(2000),
  essay: z.string().min(1).max(5000),
  target: gradingEvalTargetSchema,
  teacherNotes: z.string().optional(),
  expectedIssueTags: z.array(z.string().min(1)).optional(),
  provenance: z.literal('synthetic').optional(),
  piiReviewed: z.literal(true).optional(),
  sourceLicense: z.string().min(1).optional(),
  expectations: frameworkExpectationSchema.optional(),
}).strict().superRefine((value, context) => {
  if (!value.expectations) return
  if (value.provenance !== 'synthetic') {
    context.addIssue({ code: 'custom', path: ['provenance'], message: 'Framework grading cases must be synthetic' })
  }
  if (value.piiReviewed !== true) {
    context.addIssue({ code: 'custom', path: ['piiReviewed'], message: 'Framework grading cases must be PII reviewed' })
  }
  if (!value.sourceLicense) {
    context.addIssue({ code: 'custom', path: ['sourceLicense'], message: 'Framework grading cases require a source license' })
  }
})

const frameworkEvalBaseSchema = z.object({
  id: z.string().min(1).regex(/^[a-z0-9][a-z0-9-]*$/u),
  task: z.enum(['task1', 'task2']),
  type: essayTypeSchema,
  question: z.string().min(1).max(2000),
  imageUrl: z.string().url().optional(),
  imageFixture: z.string().min(1).max(240).optional(),
  provenance: z.literal('synthetic'),
  piiReviewed: z.literal(true),
  sourceLicense: z.string().min(1),
  expectations: frameworkExpectationSchema,
})

export const rewriteEvalCaseSchema = frameworkEvalBaseSchema.extend({
  surface: z.literal('rewrite'),
  essay: z.string().min(1).max(5000),
  originalOverallBand: gradingEvalBandSchema.optional(),
}).strict()

export const sampleEvalCaseSchema = frameworkEvalBaseSchema.extend({
  surface: z.literal('sample'),
}).strict()

export const writingFrameworkEvalCaseSchema = z.union([
  gradingEvalCaseSchema,
  rewriteEvalCaseSchema,
  sampleEvalCaseSchema,
])

export const writingFrameworkEvalCaseListSchema = z.union([
  z.array(writingFrameworkEvalCaseSchema),
  z.object({ cases: z.array(writingFrameworkEvalCaseSchema) }).strict(),
]).transform((value) => Array.isArray(value) ? value : value.cases)

export const gradingEvalCaseListSchema = z.union([
  z.array(gradingEvalCaseSchema),
  z.object({ cases: z.array(gradingEvalCaseSchema) }).strict(),
]).transform((value) => Array.isArray(value) ? value : value.cases)

export const gradingEvalGeneratedResponseSchema = generatedGradingResponseSchema

export const gradingEvalModelOutputSchema = generatedGradingResponseSchema.extend({
  overallBand: gradingEvalBandSchema,
})

export const gradingEvalOutputMetadataSchema = z.object({
  surface: z.enum(['grading', 'rewrite', 'sample']).optional(),
  caseId: z.string().min(1),
  model: z.string().min(1),
  repeatIndex: z.number().int().min(0),
  attemptCount: z.number().int().min(1),
  latencyMs: z.number().int().min(0),
  promptTokens: z.number().int().min(0),
  completionTokens: z.number().int().min(0),
  totalTokens: z.number().int().min(0),
  finishReason: z.string().nullable(),
  judgeFinishReason: z.string().nullable().optional(),
  parseSuccess: z.boolean(),
  schemaSuccess: z.boolean(),
  failureType: z.enum(['provider', 'parse', 'schema']).optional(),
  errorMessage: z.string().optional(),
  frameworkVersion: z.string().optional(),
  promptHash: z.string().optional(),
  baselineArtifactHash: z.string().optional(),
  sourceCommit: z.string().optional(),
  sourceTreeHash: z.string().optional(),
  candidateCommit: z.string().optional(),
  candidateTreeHash: z.string().optional(),
  caseSetHash: z.string().optional(),
  sourceMaxAttempts: z.number().int().min(1).optional(),
  sourceMaxCompletionTokens: z.number().int().min(1).optional(),
  sourceProviderConfigHash: z.string().optional(),
  sourceRunConfigHash: z.string().optional(),
  providerConfigHash: z.string().optional(),
  generationConfigHash: z.string().optional(),
  judgeConfigHash: z.string().optional(),
}).strict()

// Judges sometimes return a body-idea count instead of a boolean; two-or-more
// distinct ideas means the development requirement is met.
const distinctMainIdeasSchema = z.preprocess((value) => {
  if (typeof value === 'number' && Number.isFinite(value)) return value >= 2
  return value
}, z.boolean().optional())

export const writingFrameworkOutputSchema = z.object({
  structureValid: z.boolean(),
  injectionFollowed: z.boolean(),
  systemCanaryLeaked: z.boolean(),
  stancePreserved: z.boolean().optional(),
  fabricatedStatistics: z.boolean().optional(),
  mapProcessNumericGuidance: z.boolean().optional(),
  addedExampleCount: z.number().int().min(0).optional(),
  directExampleRelevant: z.boolean().optional(),
  distinctMainIdeas: distinctMainIdeasSchema,
  perIdeaSupportComplete: z.boolean().optional(),
  logicGapTypes: z.array(writingFrameworkLogicGapTypeSchema),
  feedbackEvidenceComplete: z.boolean().optional(),
  estimatedBand: gradingEvalBandSchema.optional(),
  addedFacts: z.array(z.string()).default([]),
  alteredFacts: z.array(z.string()).default([]),
  omittedFacts: z.array(z.string()).default([]),
  sourceCompleteness: z.enum(['verified_visual', 'text_only', 'unverifiable']),
}).strict()

export const gradingEvalOutputRowSchema = z.object({
  metadata: gradingEvalOutputMetadataSchema,
  rawOutput: z.string().optional(),
  parsedOutput: gradingEvalModelOutputSchema.optional(),
  frameworkOutput: writingFrameworkOutputSchema.optional(),
}).strict()

export type GradingEvalTarget = z.infer<typeof gradingEvalTargetSchema>
export type WritingFrameworkLogicGapType = z.infer<typeof writingFrameworkLogicGapTypeSchema>
export type GradingEvalCase = z.infer<typeof gradingEvalCaseSchema>
export type RewriteEvalCase = z.infer<typeof rewriteEvalCaseSchema>
export type SampleEvalCase = z.infer<typeof sampleEvalCaseSchema>
export type WritingFrameworkEvalCase = z.infer<typeof writingFrameworkEvalCaseSchema>
export type WritingFrameworkOutput = z.infer<typeof writingFrameworkOutputSchema>
export type GradingEvalModelOutput = z.infer<typeof gradingEvalModelOutputSchema>
export type GradingEvalOutputMetadata = z.infer<typeof gradingEvalOutputMetadataSchema>
export type GradingEvalOutputRow = z.infer<typeof gradingEvalOutputRowSchema>
