import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  LEARN_LESSON_IDS,
  LEARN_LESSON_ITEMS,
  LEARN_STEPS,
  countLearnWords,
  getLearnGate,
  getLearnItemLesson,
  getNextLearnStep,
  isLearnStepUnlocked,
  submitLearnDraftRequestSchema,
  type LearnDraft,
  type LearnLessonId,
  type LearnModuleState,
  type LearnTaskId,
} from '../src/learn-contracts.ts'

const issue = { kind: 'splice', quote: 'a, b', problem: 'p', hint: 'h' } as const

function draft(taskId: LearnTaskId, draftNo: number, grammar = 6, issues: LearnDraft['issues'] = [issue]): LearnDraft {
  return {
    taskId,
    draftNo,
    content: 'text',
    paraphrases: [],
    wordCount: 1,
    bands: { taskResponse: 6, coherenceCohesion: 6, lexicalResource: 6, grammaticalRange: grammar },
    overallBand: 6,
    issues,
    praise: 'ok',
    createdAt: '2026-12-30T00:00:00.000Z',
  }
}

function state(lessonIds: readonly LearnLessonId[], drafts: LearnDraft[] = [], wrong = 0): LearnModuleState {
  const itemIds = lessonIds.flatMap((id) => LEARN_LESSON_ITEMS[id])
  return {
    lessons: lessonIds.map((lessonId) => ({ lessonId, completedAt: '2026-12-30T00:00:00.000Z', sentence: null })),
    answers: Object.fromEntries(itemIds.map((id, i) => [id, i >= wrong])),
    drafts,
    gradingDraft: null,
    reminderAt: null,
  }
}

describe('learn module steps', () => {
  it('gives every question to exactly one lesson', () => {
    const all = LEARN_LESSON_IDS.flatMap((id) => LEARN_LESSON_ITEMS[id])
    assert.equal(new Set(all).size, all.length)
    assert.equal(getLearnItemLesson('1.4/layer-6'), '1.4')
    assert.equal(getLearnItemLesson('1.4/layer-7'), undefined)
  })

  it('opens the steps one after another', () => {
    assert.equal(getNextLearnStep(state([])), '1.1')
    assert.equal(isLearnStepUnlocked('1.2', state([])), false)
    assert.equal(isLearnStepUnlocked('1.2', state(['1.1'])), true)
    assert.equal(isLearnStepUnlocked('1.3', state(['1.2'])), false, '1.1 is missing')
    assert.equal(getNextLearnStep(state(['1.1', '1.2', '1.3', '1.4'])), 'c1')
  })

  it('closes a graded task after a rewrite, or at once when nothing was marked', () => {
    const lessons = ['1.1', '1.2', '1.3', '1.4'] as const
    assert.equal(getNextLearnStep(state(lessons, [draft('c1', 1)])), 'c1')
    assert.equal(getNextLearnStep(state(lessons, [draft('c1', 1), draft('c1', 2)])), '1.5')
    assert.equal(getNextLearnStep(state(lessons, [draft('c1', 1, 7, [])])), '1.5')
  })

  it('has nothing left after the last step', () => {
    const drafts = [draft('c1', 1), draft('c1', 2), draft('c2', 1), draft('c2', 2)]
    assert.equal(getNextLearnStep(state(LEARN_LESSON_IDS, drafts)), null)
    assert.equal(LEARN_STEPS.length, LEARN_LESSON_IDS.length + 2)
  })
})

describe('learn module gate', () => {
  const revised = [draft('c1', 1), draft('c1', 2), draft('c2', 1), draft('c2', 2)]

  it('opens when all four conditions are met', () => {
    assert.equal(getLearnGate(state(LEARN_LESSON_IDS, revised)).isOpen, true)
  })

  it('does not take one good lesson for the whole module', () => {
    const gate = getLearnGate(state(['1.1'], revised))
    assert.equal(gate.score.percent, 100)
    assert.equal(gate.score.isMet, false)
  })

  it('stays shut below 80% and never rounds up to it', () => {
    const total = LEARN_LESSON_IDS.flatMap((id) => LEARN_LESSON_ITEMS[id]).length
    const wrong = Math.floor(total * 0.2) + 1
    const gate = getLearnGate(state(LEARN_LESSON_IDS, revised, wrong))
    assert.ok(gate.score.percent < 80, String(gate.score.percent))
    assert.equal(gate.isOpen, false)
  })

  it('counts an answer that never arrived as wrong', () => {
    const missing = state(['1.1'])
    delete missing.answers['1.1/bet']
    const total = LEARN_LESSON_ITEMS['1.1'].length
    assert.deepEqual(getLearnGate(missing).score, {
      correct: total - 1,
      total,
      percent: Math.floor(((total - 1) / total) * 100),
      isMet: false,
    })
  })

  it('needs both tasks rewritten and grammar at 6.0 in the final one', () => {
    assert.equal(getLearnGate(state(LEARN_LESSON_IDS, revised.slice(0, 3))).revised.isMet, false)
    const weak = [draft('c1', 1, 7), draft('c1', 2, 7), draft('c2', 1, 5), draft('c2', 2, 5.5)]
    assert.deepEqual(getLearnGate(state(LEARN_LESSON_IDS, weak)).grammar, { band: 5.5, isMet: false })
    // An earlier better draft still counts: a later experiment must not shut the gate again.
    const dipped = [draft('c1', 1), draft('c1', 2), draft('c2', 1, 6), draft('c2', 2, 5.5)]
    assert.equal(getLearnGate(state(LEARN_LESSON_IDS, dipped)).isOpen, true)
  })
})

describe('learn drafts', () => {
  it('counts words the way a learner does', () => {
    assert.equal(countLearnWords("It's a well-known fact, isn’t it? 99.7%"), 8)
    assert.equal(countLearnWords(' , . '), 0)
  })

  it('wants all five paraphrases or none', () => {
    const base = { draftNo: 1, content: 'text' }
    assert.equal(submitLearnDraftRequestSchema.safeParse(base).success, true)
    assert.equal(submitLearnDraftRequestSchema.safeParse({ ...base, paraphrases: Array(5).fill('x') }).success, true)
    assert.equal(submitLearnDraftRequestSchema.safeParse({ ...base, paraphrases: ['x'] }).success, false)
  })
})
