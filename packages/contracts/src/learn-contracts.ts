import { z } from 'zod'
import { LEARN_PARAPHRASE_PROMPTS } from './learn-task-prompts.js'

export const LEARN_LESSON_IDS = ['1.1', '1.2', '1.3', '1.4', '1.5', '1.6'] as const
export const learnLessonIdSchema = z.enum(LEARN_LESSON_IDS)
export type LearnLessonId = z.infer<typeof learnLessonIdSchema>

export const LEARN_TASK_IDS = ['c1', 'c2'] as const
export const learnTaskIdSchema = z.enum(LEARN_TASK_IDS)
export type LearnTaskId = z.infer<typeof learnTaskIdSchema>

export type LearnStepId = LearnLessonId | LearnTaskId

/** The one order of Module 1. Each step opens when the one before it is done. */
export const LEARN_STEPS = ['1.1', '1.2', '1.3', '1.4', 'c1', '1.5', '1.6', 'c2'] as const satisfies readonly LearnStepId[]

export function isLearnTaskId(stepId: LearnStepId): stepId is LearnTaskId {
  return stepId === 'c1' || stepId === 'c2'
}

const items = (lessonId: LearnLessonId, group: string, count: number) =>
  Array.from({ length: count }, (_, i) => `${lessonId}/${group}-${i + 1}`)

/** Every question that counts towards the exercise score. The lesson content must hold exactly these. */
export const LEARN_LESSON_ITEMS: Record<LearnLessonId, readonly string[]> = {
  '1.1': ['1.1/bet', '1.1/average', '1.1/duel', '1.1/reasons', ...items('1.1', 'card', 8), ...items('1.1', 'pen', 4)],
  '1.2': [...items('1.2', 'join', 6), ...items('1.2', 'link', 5)],
  '1.3': [...items('1.3', 'build', 3), ...items('1.3', 'dangle', 5), ...items('1.3', 'cut', 4)],
  '1.4': [...items('1.4', 'meaning', 5), ...items('1.4', 'layer', 6), ...items('1.4', 'phrase', 5)],
  '1.5': [...items('1.5', 'force', 6), ...items('1.5', 'pen', 4), ...items('1.5', 'tone', 5)],
  '1.6': [...items('1.6', 'pen', 5), '1.6/duel', '1.6/reasons'],
}

const ITEM_LESSON = new Map<string, LearnLessonId>(
  LEARN_LESSON_IDS.flatMap((lessonId) => LEARN_LESSON_ITEMS[lessonId].map((itemId) => [itemId, lessonId] as const)),
)

export function getLearnItemLesson(itemId: string): LearnLessonId | undefined {
  return ITEM_LESSON.get(itemId)
}

/** What a draft can be marked for, and the lesson that teaches how to fix it. */
export const LEARN_ISSUE_LESSONS = {
  splice: '1.2',
  nominal: '1.3',
  colloc: '1.4',
  hedge: '1.5',
  extend: '1.6',
  grammar: null,
  task: null,
} as const satisfies Record<string, LearnLessonId | null>

export const learnIssueKindSchema = z.enum(['splice', 'nominal', 'colloc', 'hedge', 'extend', 'grammar', 'task'])
export type LearnIssueKind = z.infer<typeof learnIssueKindSchema>

export const LEARN_MAX_ISSUES = 5

export const learnIssueSchema = z.object({
  kind: learnIssueKindSchema,
  /** Copied from the draft, character for character. */
  quote: z.string().min(1).max(400),
  /** What is wrong, in Vietnamese. */
  problem: z.string().min(1).max(600),
  /** Where to look for the fix, in Vietnamese. Never the corrected sentence. */
  hint: z.string().min(1).max(600),
})
export type LearnIssue = z.infer<typeof learnIssueSchema>

const learnBandSchema = z.number().min(4).max(9).multipleOf(0.5)

export const learnBandsSchema = z.object({
  taskResponse: learnBandSchema,
  coherenceCohesion: learnBandSchema,
  lexicalResource: learnBandSchema,
  grammaticalRange: learnBandSchema,
})
export type LearnBands = z.infer<typeof learnBandsSchema>

/** The part the AI writes. The overall band is worked out by the API, never taken from the AI. */
export const generatedLearnDraftFeedbackSchema = z.object({
  bands: learnBandsSchema,
  issues: z.array(learnIssueSchema).max(20),
  praise: z.string().min(1).max(600),
})
export type GeneratedLearnDraftFeedback = z.infer<typeof generatedLearnDraftFeedbackSchema>

export const learnDraftSchema = z.object({
  taskId: learnTaskIdSchema,
  draftNo: z.number().int().positive(),
  content: z.string(),
  paraphrases: z.array(z.string()),
  wordCount: z.number().int().nonnegative(),
  bands: learnBandsSchema,
  overallBand: learnBandSchema,
  issues: z.array(learnIssueSchema),
  praise: z.string(),
  createdAt: z.string(),
})
export type LearnDraft = z.infer<typeof learnDraftSchema>

export const learnModuleStateSchema = z.object({
  lessons: z.array(z.object({
    lessonId: learnLessonIdSchema,
    completedAt: z.string(),
    /** The learner's own sentence as it stood at the end of this lesson. */
    sentence: z.string().nullable(),
  })),
  /** Whether each answered question counts as right. */
  answers: z.record(z.string(), z.boolean()),
  drafts: z.array(learnDraftSchema),
  /** A draft whose grading has not come back yet. */
  gradingDraft: z.object({ taskId: learnTaskIdSchema, draftNo: z.number().int().positive() }).nullable(),
  /** The reminder email still to be sent, if any. */
  reminderAt: z.string().nullable(),
})
export type LearnModuleState = z.infer<typeof learnModuleStateSchema>

export const LEARN_SENTENCE_MAX_LENGTH = 400

export const completeLearnLessonRequestSchema = z.object({
  answers: z.record(z.string(), z.boolean()),
  sentence: z.string().trim().min(1).max(LEARN_SENTENCE_MAX_LENGTH).optional(),
})
export type CompleteLearnLessonRequest = z.infer<typeof completeLearnLessonRequestSchema>

export const LEARN_DRAFT_MIN_WORDS = 20
export const LEARN_DRAFT_MAX_LENGTH = 2500
export const LEARN_PARAPHRASE_MAX_LENGTH = 400

export const submitLearnDraftRequestSchema = z.object({
  /** One more than the drafts already graded, so that a repeated request is recognised. */
  draftNo: z.number().int().min(1).max(200),
  content: z.string().trim().min(1).max(LEARN_DRAFT_MAX_LENGTH),
  paraphrases: z.array(z.string().trim().min(1).max(LEARN_PARAPHRASE_MAX_LENGTH)).length(LEARN_PARAPHRASE_PROMPTS.length).optional(),
})
export type SubmitLearnDraftRequest = z.infer<typeof submitLearnDraftRequestSchema>

export const LEARN_REMINDER_MAX_AHEAD_MS = 48 * 60 * 60 * 1000
/** Keeps the reminder from being used to flood an inbox. */
export const LEARN_REMINDER_MIN_GAP_MS = 10 * 60 * 60 * 1000

export const setLearnReminderRequestSchema = z.object({ remindAt: z.iso.datetime() })
export type SetLearnReminderRequest = z.infer<typeof setLearnReminderRequestSchema>

export function countLearnWords(text: string): number {
  return (text.match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g) ?? []).length
}

export function getLearnTaskDrafts(state: Pick<LearnModuleState, 'drafts'>, taskId: LearnTaskId): LearnDraft[] {
  return state.drafts.filter((draft) => draft.taskId === taskId).sort((a, b) => a.draftNo - b.draftNo)
}

/** A graded task closes once the learner has rewritten it, or when there was nothing to rewrite. */
function isTaskRevised(drafts: readonly LearnDraft[]): boolean {
  return drafts.length > 1 || drafts[0]?.issues.length === 0
}

type StepProgress = Pick<LearnModuleState, 'lessons' | 'drafts'>

export function isLearnStepDone(stepId: LearnStepId, state: StepProgress): boolean {
  if (isLearnTaskId(stepId)) return isTaskRevised(getLearnTaskDrafts(state, stepId))
  return state.lessons.some((lesson) => lesson.lessonId === stepId)
}

export function isLearnStepUnlocked(stepId: LearnStepId, state: StepProgress): boolean {
  return LEARN_STEPS.slice(0, LEARN_STEPS.indexOf(stepId)).every((earlier) => isLearnStepDone(earlier, state))
}

/** The step to do next, or null when all are done. */
export function getNextLearnStep(state: StepProgress): LearnStepId | null {
  return LEARN_STEPS.find((stepId) => !isLearnStepDone(stepId, state)) ?? null
}

export const LEARN_GATE_SCORE_PERCENT = 80
export const LEARN_GATE_GRAMMAR_BAND = 6

export interface LearnScore {
  correct: number
  total: number
  percent: number
}

/** Counts every question of the finished lessons, so an answer that never arrived is not a right one. */
export function getLearnScore(state: Pick<LearnModuleState, 'answers' | 'lessons'>): LearnScore {
  const itemIds = state.lessons.flatMap((lesson) => LEARN_LESSON_ITEMS[lesson.lessonId])
  const correct = itemIds.filter((itemId) => state.answers[itemId]).length
  return { correct, total: itemIds.length, percent: itemIds.length ? Math.floor((correct / itemIds.length) * 100) : 0 }
}

export interface LearnGate {
  score: LearnScore & { isMet: boolean }
  submitted: { count: number; isMet: boolean }
  revised: { count: number; isMet: boolean }
  grammar: { band: number | null; isMet: boolean }
  isOpen: boolean
}

/**
 * The four conditions at the end of Module 1. Grammar is the best band among the drafts of the final
 * task, so that a later experiment cannot shut a gate that was open.
 */
export function getLearnGate(state: LearnModuleState): LearnGate {
  const score = getLearnScore(state)
  const drafts = LEARN_TASK_IDS.map((taskId) => getLearnTaskDrafts(state, taskId))
  const submitted = drafts.filter((list) => list.length > 0).length
  const revised = drafts.filter(isTaskRevised).length
  const finalBands = getLearnTaskDrafts(state, 'c2').map((draft) => draft.bands.grammaticalRange)
  const band = finalBands.length ? Math.max(...finalBands) : null

  const gate = {
    // A high score on the first lesson alone must not count as the whole module.
    score: { ...score, isMet: score.percent >= LEARN_GATE_SCORE_PERCENT && LEARN_LESSON_IDS.every((id) => isLearnStepDone(id, state)) },
    submitted: { count: submitted, isMet: submitted === LEARN_TASK_IDS.length },
    revised: { count: revised, isMet: revised === LEARN_TASK_IDS.length },
    grammar: { band, isMet: band !== null && band >= LEARN_GATE_GRAMMAR_BAND },
  }
  return { ...gate, isOpen: gate.score.isMet && gate.submitted.isMet && gate.revised.isMet && gate.grammar.isMet }
}
