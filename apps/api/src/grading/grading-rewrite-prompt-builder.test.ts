import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { EssaySubmission } from '@writebuddy/contracts'
import { buildFullEssayRewritePrompt } from './grading-rewrite-prompt-builder'

const TASK2_ESSAY: EssaySubmission = {
  content: 'Some content about the topic under discussion.',
  question: 'Discuss both views and give your opinion.',
  task: 'task2',
  type: 'discussion',
}

const TASK1_ESSAY: EssaySubmission = {
  content: 'The chart shows data about consumption.',
  question: 'Summarise the information by selecting and reporting the main features.',
  task: 'task1',
  type: 'bar chart',
}

describe('buildFullEssayRewritePrompt repair handling', () => {
  describe('framework repair from reason-strings (parseGeneratedRewriteResponse format)', () => {
    it('emits specific shorten instruction when word_over_max code is present in the reason string', () => {
      // parseGeneratedRewriteResponse returns reason like:
      //   "Rewrite response framework invalid: word_over_max,body_sentence_count"
      // The repair prompt MUST map the bare code to a concrete instruction, not a generic fallback.
      const { system } = buildFullEssayRewritePrompt(TASK2_ESSAY, null, {
        repairIssues: ['Rewrite response framework invalid: word_over_max,body_sentence_count'],
      })

      assert.ok(
        system.includes('Shorten the Task 2 essay to at most 300 words'),
        'word_over_max repair must produce a concrete shorten instruction, not the generic default',
      )
    })

    it('emits specific body sentence instruction when body_sentence_count code is present', () => {
      const { system } = buildFullEssayRewritePrompt(TASK2_ESSAY, null, {
        repairIssues: ['Rewrite response framework invalid: body_sentence_count'],
      })

      assert.ok(
        system.includes('Rewrite each Task 2 body paragraph to contain 4-7 full sentences'),
        'body_sentence_count repair must map to the specific body instruction',
      )
    })

    it('emits expand instruction when word_under_min code is present', () => {
      const { system } = buildFullEssayRewritePrompt(TASK2_ESSAY, null, {
        repairIssues: ['Rewrite response framework invalid: word_under_min'],
      })

      assert.ok(
        system.includes('Expand content'),
        'word_under_min repair must map to the expand instruction',
      )
    })

    it('emits role instruction when role_mismatch code is present', () => {
      const { system } = buildFullEssayRewritePrompt(TASK2_ESSAY, null, {
        repairIssues: ['Rewrite response framework invalid: role_mismatch'],
      })

      assert.ok(
        system.includes('exact required paragraph roles'),
        'role_mismatch repair must map to the role instruction',
      )
    })

    it('does NOT fall through to the generic "Fix structural issue" default for known codes', () => {
      const { system } = buildFullEssayRewritePrompt(TASK2_ESSAY, null, {
        repairIssues: ['Rewrite response framework invalid: word_over_max,body_sentence_count,introduction_sentence_count'],
      })

      assert.ok(
        !system.includes('Fix structural issue'),
        'known codes must not fall to the generic default; the reason-string must be parsed for bare codes',
      )
    })

    it('handles multiple codes in a single reason-string and maps each', () => {
      const { system } = buildFullEssayRewritePrompt(TASK2_ESSAY, null, {
        repairIssues: ['Rewrite response framework invalid: word_over_max,body_sentence_count'],
      })

      assert.ok(system.includes('Shorten the Task 2 essay to at most 300 words'))
      assert.ok(system.includes('Rewrite each Task 2 body paragraph to contain 4-7 full sentences'))
    })
  })

  describe('framework repair from bare codes (direct validator output)', () => {
    it('still maps bare codes when passed directly', () => {
      const { system } = buildFullEssayRewritePrompt(TASK2_ESSAY, null, {
        repairIssues: ['word_over_max'],
      })

      assert.ok(system.includes('Shorten the Task 2 essay to at most 300 words'))
    })
  })

  describe('collocation repair', () => {
    it('classifies collocation reason-strings into the collocation bucket', () => {
      const { system } = buildFullEssayRewritePrompt(TASK2_ESSAY, null, {
        repairIssues: ['Rewrite response collocations did not match improved essay: count=3'],
      })

      assert.ok(
        system.includes('copied character-for-character'),
        'collocation repair must emit the verbatim-copy instruction',
      )
    })

    it('surfaces missing phrases from the reason string when present (backward-compatible)', () => {
      // The canonical collocation reason does NOT carry missing phrases (privacy: the error
      // field is persisted to ai_usage_logs). The extraction helper stays inert for the
      // canonical form but will surface phrases if a future caller passes them in-band.
      const { system } = buildFullEssayRewritePrompt(TASK2_ESSAY, null, {
        repairIssues: ['Rewrite response collocations did not match improved essay: count=2, missing=[alpha collocation; beta collocation]'],
      })

      assert.ok(
        system.includes('"alpha collocation"'),
        'when missing phrases are present in the reason, collocation repair must name them',
      )
    })

    it('does NOT surface missing phrases for the canonical privacy-safe reason form', () => {
      const { system } = buildFullEssayRewritePrompt(TASK2_ESSAY, null, {
        repairIssues: ['Rewrite response collocations did not match improved essay: count=2'],
      })

      // Canonical reason carries only a count; the prompt must not invent phrases.
      assert.ok(system.includes('copied character-for-character'))
      assert.ok(!system.includes('NOT found verbatim'))
    })
  })

  describe('Task 2 prompt recenter (word target + body prefer + fit-300)', () => {
    it('targets 260-290 words instead of the hard 250-300 edge', () => {
      const { system } = buildFullEssayRewritePrompt(TASK2_ESSAY, null, {})

      assert.ok(
        system.includes('260-290'),
        'Task 2 system prompt should target the safer 260-290 word band to avoid the 250/300 edges',
      )
    })

    it('prefers 5-6 body sentences to leave ceiling headroom under the 4-7 hard bound', () => {
      const { system } = buildFullEssayRewritePrompt(TASK2_ESSAY, null, {})

      assert.ok(
        system.includes('5-6') || system.includes('5 to 6'),
        'Task 2 system prompt should prefer 5-6 body sentences to reduce ceiling tension',
      )
    })
  })

  describe('Task 1 prompt regression', () => {
    it('does not include Task 2 word target in Task 1 prompts', () => {
      const { system } = buildFullEssayRewritePrompt(TASK1_ESSAY, null, {})

      assert.ok(!system.includes('260-290'), 'Task 1 must not carry the Task 2 word recenter')
    })
  })
})
