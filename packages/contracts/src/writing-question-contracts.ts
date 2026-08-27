import { z } from 'zod'

export const writingQuestionTaskSchema = z.enum(['task1', 'task2'])
export type WritingQuestionTask = z.infer<typeof writingQuestionTaskSchema>

export const writingQuestionResponseSchema = z.object({
  id: z.string(),
  task: writingQuestionTaskSchema,
  type: z.string(),
  title: z.string(),
  prompt: z.string(),
  imageUrl: z.string().optional(),
  sourceUrl: z.string().optional(),
  tags: z.array(z.string()),
})

export type WritingQuestionResponse = z.infer<typeof writingQuestionResponseSchema>

export const writingQuestionsListResponseSchema = z.object({
  items: z.array(writingQuestionResponseSchema),
  total: z.number(),
})

export type WritingQuestionsListResponse = z.infer<typeof writingQuestionsListResponseSchema>

export const TYPE_LABEL_MAP: Record<string, string> = {
  // Task 1 graph types
  'bar chart': 'Bar Chart',
  'line graph': 'Line Graph',
  'pie chart': 'Pie Chart',
  'table': 'Table',
  'map': 'Map',
  'process': 'Process',
  'mixed': 'Mixed',
  'unknown': 'Other',
  // Task 2 essay types
  'agree or disagree': 'Agree/Disagree',
  'discussion': 'Discussion',
  'causes, problems and solutions': 'Causes & Solutions',
  'advantages and disadvantages': 'Advantages/Disadvantages',
  'two-part question': 'Two-Part Question',
  'positive or negative development': 'Positive/Negative',
}

export function getTypeLabel(type: string): string {
  return TYPE_LABEL_MAP[type] ?? type.charAt(0).toUpperCase() + type.slice(1)
}

export function getTaskLabel(task: WritingQuestionTask): string {
  return task === 'task1' ? 'Task 1' : 'Task 2'
}

/**
 * Bumped whenever the guide JSON shape or prompt changes; cached docs whose
 * `writingGuide.version` differs from this constant are regenerated lazily
 * (and by the prewarm command). A bump forces lazy regeneration of every
 * differently-stamped cache — there is no big-bang invalidate — while caches
 * already carrying the current stamp are additionally re-parsed on read,
 * because a stamp alone does not prove the sections passed the current
 * framework.
 *
 * The template-echo patch deliberately does NOT bump this constant: the
 * parse-path `template_echo` check invalidates only echoed caches lazily, so
 * the healthy majority keeps its cache. Bump only for a deliberate
 * mass-revalidation of every cached guide (token-cost decision).
 */
export const GUIDE_SCHEMA_VERSION = '2026-08-16-v1'

/**
 * Legacy compat field inside a body section: the guide prompt no longer asks
 * for embedded collocations and the API parser strips any a model still emits
 * by habit, but cached docs from older schema versions can still carry them,
 * so the schema keeps tolerating the shape. The right-side collocation panel
 * owns the live collocation surface via its dedicated endpoint.
 */
export const guideCollocationSchema = z.object({
  phrase: z.string(),
  meaning: z.string(),
})
export type GuideCollocation = z.infer<typeof guideCollocationSchema>

/**
 * Intro scaffold: a paraphrase hint for sentence 1 (reword the prompt) and a
 * thesis hint for sentence 2 (answer the question). Drives the two fixed
 * sentences of a Task 2 introduction.
 */
export const introSectionSchema = z.object({
  kind: z.literal('intro'),
  paraphraseHint: z.string(),
  thesisHint: z.string(),
})

/**
 * One developed idea inside a body paragraph, following the
 * Idea → Explain → Example → Effect chain an IELTS teacher walks a student
 * through. Each field is a short Vietnamese string with hard length limits
 * enforced in the prompt builder.
 */
export const bodyIdeaSchema = z.object({
  idea: z.string(),
  explain: z.string(),
  example: z.string(),
  effect: z.string(),
})
export type BodyIdea = z.infer<typeof bodyIdeaSchema>

/**
 * Body paragraph scaffold: a topic sentence, 1-2 developed ideas joined by an
 * optional Or/And connector, and a legacy collocations field kept for cached
 * doc compatibility (newly generated guides always parse to an empty list).
 */
export const bodySectionSchema = z.object({
  kind: z.literal('body'),
  title: z.string(),
  topicSentence: z.string(),
  ideas: z.array(bodyIdeaSchema).min(1).max(2),
  connector: z.enum(['and', 'or']).optional(),
  collocations: z.array(guideCollocationSchema).max(6).default([]),
})

/**
 * Conclusion scaffold: summarize the main arguments and restate the position.
 */
export const conclusionSectionSchema = z.object({
  kind: z.literal('conclusion'),
  summary: z.string(),
  restate: z.string(),
})

/**
 * Paraphrasing scaffold: 1+ chains of sentence transformations
 * (e.g. ["Noise levels rise sharply", "Concentration becomes difficult",
 * "Readers lose focus"]). Each chain must have at least 2 steps.
 */
export const paraphrasingSectionSchema = z.object({
  kind: z.literal('paraphrasing'),
  chains: z.array(z.array(z.string()).min(2)).min(1),
})

/**
 * The visual family a Task 1 prompt belongs to. It drives which overview and
 * body strategy the guide teaches: static comparison, change over time,
 * spatial map changes, or a process cycle.
 */
export const task1VisualTypeSchema = z.enum(['no-change', 'changes-over-time', 'map', 'process'])
export type Task1VisualType = z.infer<typeof task1VisualTypeSchema>

/**
 * Task 1 introduction scaffold: how to paraphrase the prompt into exactly one
 * sentence (IELTS Task 1 introductions are a single-sentence paraphrase; the
 * one-sentence limit itself is enforced in the prompt builder).
 */
export const t1IntroductionSectionSchema = z.object({
  kind: z.literal('t1-introduction'),
  paraphraseHint: z.string().min(1),
})

/**
 * Task 1 overview scaffold: the visual's family decides the overview
 * strategy, `overviewHint` names 2-3 qualitative features and must not
 * quote specific figures.
 */
export const t1OverviewSectionSchema = z.object({
  kind: z.literal('t1-overview'),
  visualType: task1VisualTypeSchema,
  overviewHint: z.string().min(1),
})

/**
 * Task 1 body scaffold: how to group the visual's data into this paragraph
 * and what to compare inside it. `title` is a plain string because parity of
 * the required 'Body 1'/'Body 2' ordering is enforced at the API validator
 * (after normalize), mirroring how Task 2 body titles are handled.
 */
export const t1BodySectionSchema = z.object({
  kind: z.literal('t1-body'),
  title: z.string(),
  dataGrouping: z.string().min(1),
  comparisonFocus: z.string().min(1),
})

/**
 * Generic section — the legacy flat shape (title + content + optional items).
 * Kept as the fallback path: Task 1 guides, static fallback, and any unknown
 * `kind` the frontend receives during a rollout skew window render as generic.
 */
export const genericSectionSchema = z.object({
  kind: z.literal('generic'),
  title: z.string(),
  content: z.string(),
  items: z.array(z.object({ label: z.string(), text: z.string() })).optional(),
})

/**
 * Discriminated union over `kind`. The frontend switches on `kind` and falls
 * back to the generic renderer for any unknown/missing kind, so adding a new
 * kind later is non-breaking for already-shipped frontends. Task 1 has its
 * own scaffold kinds; `generic` stays the fallback for the static fallback
 * guide and any unknown kind during a rollout skew window.
 */
export const guideSectionSchema = z.discriminatedUnion('kind', [
  introSectionSchema,
  bodySectionSchema,
  conclusionSectionSchema,
  paraphrasingSectionSchema,
  t1IntroductionSectionSchema,
  t1OverviewSectionSchema,
  t1BodySectionSchema,
  genericSectionSchema,
])
export type GuideSection = z.infer<typeof guideSectionSchema>

export const writingGuideResponseSchema = z.object({
  questionId: z.string(),
  sections: z.array(guideSectionSchema).min(1),
  generatedAt: z.string(),
  version: z.string().optional(),
})
export type WritingGuideResponse = z.infer<typeof writingGuideResponseSchema>
