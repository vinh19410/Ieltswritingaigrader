import { z } from 'zod'
import { phoneticSchema, strictPhoneticSchema, tryNormalizePhonetic } from './phonetic-contracts.js'

export const essayTypeSchema = z.enum([
  'bar chart', 'line graph', 'pie chart', 'table', 'map', 'process', 'mixed', 'unknown',
  'agree or disagree', 'discussion', 'causes, problems and solutions',
  'advantages and disadvantages', 'two-part question', 'positive or negative development',
  'opinion', 'advantages', 'problem-solution', 'report',
])

export type EssayType = z.infer<typeof essayTypeSchema>

/** Full Task 1 (visual/chart) types for admin dropdowns. */
export const TASK1_ESSAY_TYPES = [
  'bar chart',
  'line graph',
  'pie chart',
  'table',
  'map',
  'process',
  'mixed',
  'unknown',
] as const satisfies readonly EssayType[]

/** Full Task 2 (essay) types for admin dropdowns. */
export const TASK2_ESSAY_TYPES = [
  'opinion',
  'agree or disagree',
  'discussion',
  'causes, problems and solutions',
  'advantages and disadvantages',
  'advantages',
  'two-part question',
  'positive or negative development',
  'problem-solution',
  'report',
] as const satisfies readonly EssayType[]

// Compile-time completeness: every EssayType must appear in one of the two lists.
type _AllEssayTypesRouted = Exclude<
  EssayType,
  (typeof TASK1_ESSAY_TYPES)[number] | (typeof TASK2_ESSAY_TYPES)[number]
> extends never
  ? true
  : never
const _essayTypesRouted: _AllEssayTypesRouted = true
void _essayTypesRouted

/** Longest typed essay the API accepts, counted like `string.length`. */
export const ESSAY_CONTENT_MAX_LENGTH = 5000

export const essaySubmissionSchema = z.object({
  content: z.string().max(ESSAY_CONTENT_MAX_LENGTH),
  question: z.string().min(1).max(2000),
  task: z.enum(['task1', 'task2']),
  type: essayTypeSchema,
  questionId: z.string().optional(),
})

export type EssaySubmission = z.infer<typeof essaySubmissionSchema>

export const fileEssaySubmissionSchema = essaySubmissionSchema.extend({
  content: z.string().max(8000),
})

export type FileEssaySubmission = z.infer<typeof fileEssaySubmissionSchema>

export const gradingRequestSchema = z.object({
  essay: essaySubmissionSchema,
})

export type GradingRequest = z.infer<typeof gradingRequestSchema>

export const fullTestGradingRequestSchema = z.object({
  essays: z.object({
    task1: essaySubmissionSchema.extend({ task: z.literal('task1') }),
    task2: essaySubmissionSchema.extend({ task: z.literal('task2') }),
  }),
})

export type FullTestGradingRequest = z.infer<typeof fullTestGradingRequestSchema>

// subCriteria scores follow the IELTS band scale (max 9). Historical records may
// contain values > 9 from the old 0-10 prompt; preprocess clamps them so existing
// submissions still parse while new grading is bounded to 0-9.
export const subCriteriaSchema = z.record(
  z.string(),
  z.preprocess(
    (v) => (typeof v === 'number' && v > 9 ? 9 : v),
    z.number().min(0).max(9),
  ),
)

export type SubCriteria = z.infer<typeof subCriteriaSchema>

const bandScoreSchema = z.number().min(4).max(9).refine(v => v % 0.5 === 0, 'Band must be in 0.5 increments')

export const generatedCriterionBandScoreSchema = z.number().int().min(4).max(9)

export const strengthItemSchema = z.object({
  text: z.string(),
  canUpgradeFurther: z.boolean(),
  upgradeHint: z.string(),
})

export type StrengthItem = z.infer<typeof strengthItemSchema>

export const suggestionItemSchema = z.object({
  problem: z.string(),
  fix: z.string(),
  explanation: z.string(),
})

export type SuggestionItem = z.infer<typeof suggestionItemSchema>

export const criteriaScoreSchema = z.object({
  band: bandScoreSchema,
  description: z.string(),
  strengths: z.array(z.union([strengthItemSchema, z.string()])),
  weaknesses: z.array(z.string()),
  suggestions: z.array(z.union([suggestionItemSchema, z.string()])),
  subCriteria: subCriteriaSchema.optional(),
})

export const generatedCriteriaScoreSchema = criteriaScoreSchema.extend({
  band: generatedCriterionBandScoreSchema,
})

export type CriteriaScore = z.infer<typeof criteriaScoreSchema>

export const inlineErrorCriterionSchema = z.enum([
  "taskResponse",
  "coherenceCohesion",
  "lexicalResource",
  "grammaticalRange",
])

export type InlineErrorCriterion = z.infer<typeof inlineErrorCriterionSchema>

export const errorSeveritySchema = z.enum(['critical', 'major', 'minor', 'low'])
export type ErrorSeverity = z.infer<typeof errorSeveritySchema>

export const grammarErrorExampleSchema = z.object({
  text: z.string(),
  correction: z.string(),
  explanation: z.string(),
  criterion: inlineErrorCriterionSchema,
  instructorGuidance: z.string().optional(),
  ieltsSuggestion: z.string().optional(),
  severity: errorSeveritySchema.optional(),
  errorType: z.string().optional(),
})

export type GrammarErrorExample = z.infer<typeof grammarErrorExampleSchema>

export const grammarErrorSchema = z.object({
  category: z.string(),
  count: z.number().int().min(0),
  examples: z.array(grammarErrorExampleSchema),
})

export type GrammarError = z.infer<typeof grammarErrorSchema>

export const paragraphFeedbackSchema = z.object({
  paragraph: z.enum(['introduction', 'overview', 'body1', 'body2', 'conclusion']),
  quote: z.string(),
  comment: z.string(),
  rewrite: z.string(),
})

export type ParagraphFeedback = z.infer<typeof paragraphFeedbackSchema>

/**
 * The fixed eight-label taxonomy for logic-chain flaw classification. The LLM
 * is instructed to pick exactly one of these strings verbatim; the floormap on
 * `flawType` drops anything outside this set so a model hallucination or casing
 * variant never renders as an arbitrary UI badge.
 */
export const LOGIC_FLAW_TYPES = [
  'Hasty Generalization',
  'Slippery Slope',
  'False Cause',
  'Anecdotal Evidence',
  'Missing Consequence',
  'Unsupported Claim',
  'Overgeneralization',
  'Either/Or Fallacy',
] as const

const KNOWN_LOGIC_FLAW_TYPES = new Set<string>(LOGIC_FLAW_TYPES)

// Optional non-empty string for the logic-analysis coaching fields: an empty or
// whitespace-only value maps to undefined so a model that blanks one of them
// degrades gracefully (the UI hides the affected block) instead of failing the
// whole grade's schema parse and burning a retry attempt.
const optionalFilledString = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() ? value : undefined),
  z.string().min(1).optional(),
)

/**
 * Task 2 logic-chain analysis: the reasoning gaps a human examiner marks in the
 * "Logic hiện tại → Vấn đề → Logic nên viết" table. Operates above the sentence
 * level (Task Response), so it is distinct from span-level `errors[]` and
 * full-sentence `sentenceCorrections`.
 */
export const logicAnalysisItemSchema = z.object({
  currentLogic: z.string().min(1),
  problem: z.string().min(1),
  recommendedLogic: z.string().min(1),
  // Taxonomic label classifying the reasoning gap, picked from the fixed
  // eight-label set in LOGIC_FLAW_TYPES. Optional so existing stored results
  // without this field still parse. The preprocess step maps anything outside
  // the known set to undefined so a model hallucination or off-taxonomy label
  // never reaches the UI badge.
  flawType: z.preprocess(
    (value) =>
      typeof value === 'string' && KNOWN_LOGIC_FLAW_TYPES.has(value) ? value : undefined,
    z.string().optional(),
  ),
  // Verbatim anchor (at most 18 words) copied from the learner's essay. The
  // grading prompt requires it on new grades; the API drops a quote that is not
  // actually a substring of the essay. Optional so stored results without it
  // still parse. Rendered as the "Câu trong bài" blockquote above the chain.
  essayQuote: optionalFilledString,
  // Vietnamese (at most 35 words): which link was added/removed/reordered
  // between currentLogic and recommendedLogic. Optional for backward compat.
  whatChanged: optionalFilledString,
  // Vietnamese (at most 35 words): how the recommended chain answers the
  // question / makes the idea clearer. Optional for backward compat.
  whyClearer: optionalFilledString,
})

export type LogicAnalysisItem = z.infer<typeof logicAnalysisItemSchema>

/**
 * Full-sentence rewrite of one of the most impactful sentences, mirroring the
 * teacher "Original → Problem(Criterion) → Rewrite" table. Distinct from `errors[]`
 * (span-level grammar/lexical fixes): a `sentenceCorrection` rewrites a whole
 * sentence and tags the single most-affected criterion. Bounded to a top-N set so
 * band-6 learners are not overwhelmed; the count cap is enforced by the API
 * sanitizer, not this schema, so an over-long model reply is trimmed rather than
 * rejected.
 */
export const sentenceCorrectionSchema = z.object({
  original: z.string().min(1),
  problem: z.string().min(1),
  criterion: inlineErrorCriterionSchema,
  rewrite: z.string().min(1),
})

export type SentenceCorrection = z.infer<typeof sentenceCorrectionSchema>

export const vocabularyEnhancementSchema = z.object({
  word: z.string().min(1),
  meaningVi: z.string().min(1),
  exampleSentenceWithBlank: z.string().min(1),
})

export type VocabularyEnhancement = z.infer<typeof vocabularyEnhancementSchema>

export const improvedEssayCollocationSchema = z.object({
  phrase: z.string().min(1),
  phonetic: phoneticSchema,
  meaningVi: z.string().min(1),
})

export type ImprovedEssayCollocation = z.infer<typeof improvedEssayCollocationSchema>

export const improvedEssayCollocationsSchema = z.array(improvedEssayCollocationSchema).length(10)

/**
 * Cache boundary schema preserves the stored pronunciation so the alignment
 * helper can detect and persist canonicalization repairs.
 */
export const improvedEssayCollocationsCacheSchema = z.array(z.object({
  phrase: z.string().min(1),
  phonetic: z.string().refine((value) => tryNormalizePhonetic(value) !== null, 'Invalid phonetic pronunciation'),
  meaningVi: z.string().min(1),
})).length(10)

/**
 * Generation-only boundary: rejects English respelling in `phonetic` in addition to
 * everything `improvedEssayCollocationSchema` already checks. Use only to validate
 * fresh AI output; cache/read paths must keep using `improvedEssayCollocationSchema`
 * / `improvedEssayCollocationsCacheSchema` so already-stored respelling keeps serving.
 */
export const generatedImprovedEssayCollocationSchema = improvedEssayCollocationSchema.extend({
  phonetic: strictPhoneticSchema,
})

export const generatedImprovedEssayCollocationsSchema = z.array(generatedImprovedEssayCollocationSchema).length(10)

const upgradedBandsSchema = z.object({
  taskResponse: bandScoreSchema,
  coherenceCohesion: bandScoreSchema,
  lexicalResource: bandScoreSchema,
  grammaticalRange: bandScoreSchema,
})

export const wordCountWarningSchema = z.object({
  status: z.enum(['under', 'over']),
  min: z.number().int().positive(),
  max: z.number().int().positive().optional(),
  count: z.number().int().min(0),
  messageVi: z.string().min(1),
})

export type WordCountWarning = z.infer<typeof wordCountWarningSchema>

export const generatedUpgradedBandsSchema = z.object({
  taskResponse: generatedCriterionBandScoreSchema,
  coherenceCohesion: generatedCriterionBandScoreSchema,
  lexicalResource: generatedCriterionBandScoreSchema,
  grammaticalRange: generatedCriterionBandScoreSchema,
})

export const gradingResponseSchema = z.object({
  overallBand: bandScoreSchema,
  taskResponse: criteriaScoreSchema,
  coherenceCohesion: criteriaScoreSchema,
  lexicalResource: criteriaScoreSchema,
  grammaticalRange: criteriaScoreSchema,
  essay: essaySubmissionSchema,
  errors: z.array(grammarErrorSchema),
  paragraphFeedback: z.array(paragraphFeedbackSchema).optional(),
  logicAnalysis: z.array(logicAnalysisItemSchema).optional(),
  sentenceCorrections: z.array(sentenceCorrectionSchema).optional(),
  vocabularyEnhancements: z.array(vocabularyEnhancementSchema).max(10).optional(),
  fullEssayRewrite: z.string().min(1).optional(),
  submissionId: z.string().min(1).optional(),
  improvedEssayCollocations: z.array(improvedEssayCollocationSchema).optional(),
  upgradedBands: upgradedBandsSchema.optional(),
  upgradedOverallBand: bandScoreSchema.optional(),
  wordCount: z.number().int().min(0).optional(),
  wordCountWarning: wordCountWarningSchema.optional(),
  /** Holistic coaching bullets (5–7). Optional for backward-compatible stored results. */
  strengthsSummary: z.array(z.string().min(1)).min(5).max(7).optional(),
})

export const generatedGradingResponseSchema = z.object({
  taskResponse: generatedCriteriaScoreSchema,
  coherenceCohesion: generatedCriteriaScoreSchema,
  lexicalResource: generatedCriteriaScoreSchema,
  grammaticalRange: generatedCriteriaScoreSchema,
  errors: z.array(grammarErrorSchema),
  paragraphFeedback: z.array(paragraphFeedbackSchema).optional(),
  logicAnalysis: z.array(logicAnalysisItemSchema).optional(),
  sentenceCorrections: z.array(sentenceCorrectionSchema).optional(),
  vocabularyEnhancements: z.array(vocabularyEnhancementSchema).max(10).optional(),
  strengthsSummary: z.array(z.string().min(1)).min(5).max(7).optional(),
})

export type GeneratedGradingResponse = z.infer<typeof generatedGradingResponseSchema>

export const gradingRewriteResponseSchema = z.object({
  fullEssayRewrite: z.string().min(1),
  topicCollocations: improvedEssayCollocationsSchema,
  upgradedBands: upgradedBandsSchema.optional(),
  upgradedOverallBand: bandScoreSchema.optional(),
  wordCount: z.number().int().min(0).optional(),
})

export const generatedGradingRewriteResponseSchema = z.object({
  paragraphs: z.array(z.object({
    role: z.enum(['introduction', 'overview', 'body1', 'body2', 'conclusion']),
    content: z.string().min(1),
  })).length(4),
  topicCollocations: generatedImprovedEssayCollocationsSchema,
  upgradedBands: generatedUpgradedBandsSchema,
  wordCount: z.number().int().min(1),
})

export type GeneratedGradingRewriteResponse = z.infer<typeof generatedGradingRewriteResponseSchema>

export type GradingRewriteResponse = z.infer<typeof gradingRewriteResponseSchema>

export type GradingResponse = z.infer<typeof gradingResponseSchema>

export const gradingSubmitResponseSchema = z.object({
  status: z.literal('completed'),
  result: gradingResponseSchema,
})

export type GradingSubmitResponse = z.infer<typeof gradingSubmitResponseSchema>

export const fileGradingResponseSchema = gradingResponseSchema.extend({
  essay: fileEssaySubmissionSchema,
})

export type FileGradingResponse = z.infer<typeof fileGradingResponseSchema>

export const fileGradingSubmitResponseSchema = z.object({
  status: z.literal('completed'),
  result: fileGradingResponseSchema,
})

export type FileGradingSubmitResponse = z.infer<typeof fileGradingSubmitResponseSchema>

const noResponseCriteriaScoreSchema = z.object({
  band: z.literal(0),
  description: z.string(),
  strengths: z.array(z.union([strengthItemSchema, z.string()])),
  weaknesses: z.array(z.string()),
  suggestions: z.array(z.union([suggestionItemSchema, z.string()])),
})

export const noResponseGradingResultSchema = z.object({
  status: z.literal('no_response'),
  overallBand: z.literal(0),
  taskResponse: noResponseCriteriaScoreSchema,
  coherenceCohesion: noResponseCriteriaScoreSchema,
  lexicalResource: noResponseCriteriaScoreSchema,
  grammaticalRange: noResponseCriteriaScoreSchema,
  essay: essaySubmissionSchema,
  errors: z.array(grammarErrorSchema),
  wordCount: z.literal(0),
})

export type NoResponseGradingResult = z.infer<typeof noResponseGradingResultSchema>

export const fullTestTaskResultSchema = z.union([
  gradingResponseSchema,
  noResponseGradingResultSchema,
])

export type FullTestTaskResult = z.infer<typeof fullTestTaskResultSchema>

/**
 * Present once the server persists the Task 1 + Task 2 pairing. Auto-email uses it to
 * address the combined report; it is absent when neither task produced a stored submission.
 */
const fullTestSessionIdSchema = z.string().min(1).optional()

export const fullTestGradingSubmitResponseSchema = z.discriminatedUnion('status', [
  z.object({
    status: z.literal('completed'),
    task1Result: fullTestTaskResultSchema,
    task2Result: fullTestTaskResultSchema,
    fullTestSessionId: fullTestSessionIdSchema,
  }),
  z.object({
    status: z.literal('partial'),
    task1Result: fullTestTaskResultSchema,
    task2Error: z.string(),
    fullTestSessionId: fullTestSessionIdSchema,
  }),
])

export type FullTestGradingSubmitResponse = z.infer<typeof fullTestGradingSubmitResponseSchema>
