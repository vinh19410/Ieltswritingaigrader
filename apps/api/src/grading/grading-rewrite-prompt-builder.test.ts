import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import type { EssaySubmission } from '@writebuddy/contracts'
import { buildFullEssayRewritePrompt, extractStructureIssueCodes } from './grading-rewrite-prompt-builder'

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

const TASK1_MAP_ESSAY: EssaySubmission = {
  content: 'The maps show the layout of the town center.',
  question: 'Describe the changes to the town center.',
  task: 'task1',
  type: 'map',
}

const TASK1_PROCESS_ESSAY: EssaySubmission = {
  content: 'The diagram shows how electricity is produced.',
  question: 'Describe the stages of the process.',
  task: 'task1',
  type: 'process',
}

const TASK1_TABLE_ESSAY: EssaySubmission = {
  content: 'The table shows spending across five categories.',
  question: 'Summarise the information in the table.',
  task: 'task1',
  type: 'table',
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

    it('bans specific figures in the Task 1 overview and keeps source figures in the body', () => {
      const { system } = buildFullEssayRewritePrompt(TASK1_ESSAY, null, {})

      assert.ok(system.includes('Overview exception'), 'Task 1 must generalize overview figures')
      assert.ok(system.includes('no specific figures'), 'Task 1 hard limits must ban overview figures')
      assert.ok(system.includes('2-3 qualitative sentences'), 'Task 1 overview must allow 2-3 sentences')
      assert.ok(!system.includes('overview exactly 2 sentences'), 'Task 1 must not keep the old 2-sentence lock')
    })

    it('does not treat overview figure or sentence-count issues as expand-to-160 repairs', () => {
      const { user } = buildFullEssayRewritePrompt(TASK1_ESSAY, null, {
        repairIssues: ['Rewrite response framework invalid: overview_specific_figures,overall_sentence_count'],
      })

      assert.ok(!user.includes('Expand to at least 160 words'), 'figure/sentence overview issues must not trigger expansion')
      assert.ok(user.includes('Do not add new ideas'), 'overview figure repair should stay a structure repair')
    })
  })

  describe('extractStructureIssueCodes', () => {
    it('parses overview_specific_figures from a framework reason-string', () => {
      assert.deepEqual(
        extractStructureIssueCodes(['Rewrite response framework invalid: overview_specific_figures']),
        ['overview_specific_figures'],
      )
    })
  })

  describe('Task 2 alignment payload cap (prevent word_over_max overload)', () => {
    // Forwarding the full grading-doc feedback (up to 8 sentence corrections + unbounded logic
    // analysis) into the rewrite prompt overloaded the 300-word target and dropped the rewrite
    // success rate to ~35% in production. The prompt builder caps the forwarded items so the
    // model can realize the highest-impact feedback without brushing the structure ceiling.

    const buildCorrections = (count: number) =>
      Array.from({ length: count }, (_, i) => ({
        original: `original-marker-${i}`,
        problem: `problem-${i}`,
        criterion: 'grammaticalRange' as const,
        rewrite: `rewrite-marker-${i}`,
      }))

    const buildChains = (count: number) =>
      Array.from({ length: count }, (_, i) => ({
        currentLogic: `current-logic-${i}`,
        problem: `problem-${i}`,
        recommendedLogic: `recommended-chain-${i}`,
      }))

    it('caps sentenceCorrections to the top 3 when more are provided', () => {
      const { system } = buildFullEssayRewritePrompt(TASK2_ESSAY, null, {
        sentenceCorrections: buildCorrections(5),
      })

      assert.ok(system.includes('rewrite-marker-0'), 'first correction must be forwarded')
      assert.ok(system.includes('rewrite-marker-2'), 'third correction must be forwarded')
      assert.ok(!system.includes('rewrite-marker-3'), 'fourth correction must be trimmed')
      assert.ok(!system.includes('rewrite-marker-4'), 'fifth correction must be trimmed')
    })

    it('caps logicAnalysis chains to the top 2 when more are provided', () => {
      const { system } = buildFullEssayRewritePrompt(TASK2_ESSAY, null, {
        logicAnalysis: buildChains(4),
      })

      assert.ok(system.includes('recommended-chain-0'), 'first chain must be forwarded')
      assert.ok(system.includes('recommended-chain-1'), 'second chain must be forwarded')
      assert.ok(!system.includes('recommended-chain-2'), 'third chain must be trimmed')
      assert.ok(!system.includes('recommended-chain-3'), 'fourth chain must be trimmed')
    })

    it('preserves order — the first N items win, later items are dropped', () => {
      const { system } = buildFullEssayRewritePrompt(TASK2_ESSAY, null, {
        sentenceCorrections: buildCorrections(6),
        logicAnalysis: buildChains(6),
      })

      // First items present, last items absent — confirms slice(0, N) ordering
      assert.ok(system.includes('rewrite-marker-0') && !system.includes('rewrite-marker-5'))
      assert.ok(system.includes('recommended-chain-0') && !system.includes('recommended-chain-5'))
    })

    it('returns no alignment block when both arrays are empty (regression guard)', () => {
      const { system } = buildFullEssayRewritePrompt(TASK2_ESSAY, null, {
        sentenceCorrections: [],
        logicAnalysis: [],
      })

      assert.ok(
        !system.includes('Alignment with already-diagnosed feedback'),
        'empty alignment arrays must not produce an alignment block',
      )
    })
  })
})

describe('Task 1 academic report vocabulary guidance', () => {
  it('requires selective academic comparison/report collocations in the system prompt (chart)', () => {
    const { system } = buildFullEssayRewritePrompt(TASK1_ESSAY, null, {})

    assert.ok(system.includes('ACADEMIC REPORT LANGUAGE'), 'must demand academic report register')
    assert.ok(system.includes('Be SELECTIVE'), 'must demand selective high-value items')
    assert.ok(system.includes('high-value'), 'must demand high-value items')
    assert.ok(system.includes('COMPARISON/REPORT'), 'must favor comparison/report language')
    assert.ok(system.includes('illustrate register only'), 'example phrases must carry the no-lift guard')
    assert.ok(system.includes('rose steadily'), 'chart hint must include a trend example')
    assert.ok(
      system.includes('accounted for the largest proportion'),
      'chart hint must include a proportion example',
    )
  })

  it('keeps the hard collocation rules (exactly 10, verbatim) in the Task 1 system prompt', () => {
    const { system } = buildFullEssayRewritePrompt(TASK1_ESSAY, null, {})

    assert.ok(system.includes('exactly 10'), 'exactly-10 rule must survive')
    assert.ok(system.includes('verbatim'), 'verbatim-in-paragraphs rule must survive')
    assert.ok(
      !system.includes('highly useful for this IELTS topic'),
      'the replaced generic topic-word bullet must be gone from Task 1',
    )
  })

  it('gives map essays spatial-change hints and no trend examples', () => {
    const { system } = buildFullEssayRewritePrompt(TASK1_MAP_ESSAY, null, {})

    assert.ok(system.includes('was converted into'), 'map hint must include spatial-change language')
    assert.ok(!system.includes('rose steadily'), 'map hint must not include the trend example')
  })

  it('gives process essays stage hints and no trend examples', () => {
    const { system } = buildFullEssayRewritePrompt(TASK1_PROCESS_ESSAY, null, {})

    assert.ok(system.includes('undergoes'), 'process hint must include stage language')
    assert.ok(!system.includes('rose steadily'), 'process hint must not include the trend example')
  })

  it('routes table essays to the chart fallback with the no-time-axis escape', () => {
    const { system } = buildFullEssayRewritePrompt(TASK1_TABLE_ESSAY, null, {})

    assert.ok(
      system.includes('no time axis'),
      'static-data fallback must tell the model to drop trend language without a time axis',
    )
    assert.ok(
      system.includes('accounted for the largest proportion'),
      'table fallback must include comparison/proportion language',
    )
  })

  it('instructs the rewrite body itself to keep the same report lexicon (lexicon consistency)', () => {
    const { system } = buildFullEssayRewritePrompt(TASK1_ESSAY, null, {})

    assert.ok(
      system.includes('select the 10 collocations from wording the paragraphs actually use'),
      'lexicon-consistency line must tie collocation selection to actual paragraph wording',
    )
  })

  it('uses the academic-report framing and rule line in the Task 1 user prompt', () => {
    const { user } = buildFullEssayRewritePrompt(TASK1_ESSAY, null, {})

    assert.ok(
      user.includes('identify 10 academic report collocations from the improved essay'),
      'Task 1 framing line must replace the topic-related wording',
    )
    assert.ok(
      user.includes('Choose selective academic phrases'),
      'Task 1 topicCollocations rule must carry selective academic guidance',
    )
    assert.ok(
      user.includes('copied verbatim from the combined paragraph content'),
      'verbatim rule must survive in the Task 1 user prompt',
    )
    assert.ok(user.includes('/fəˈnet.ɪk/'), 'IPA example must survive')
    assert.ok(user.includes('under 12 words'), 'meaningVi limit must survive')
  })

  it('keeps the academic-report constraint on the single collocation repair attempt (Task 1)', () => {
    const { system, user } = buildFullEssayRewritePrompt(TASK1_ESSAY, null, {
      repairIssues: [
        'Rewrite response collocations did not match improved essay: count=2, missing=[alpha collocation; beta collocation]',
      ],
    })

    assert.ok(
      system.includes('academic report register'),
      'system repair guidance must preserve the academic report register for Task 1',
    )
    assert.ok(
      user.includes('highest-value academic comparison/report phrases'),
      'user repair guidance must prefer academic comparison/report phrases for Task 1',
    )
  })

  it('keeps Task 2 prompts free of every new Task 1 guidance marker', () => {
    const { system, user } = buildFullEssayRewritePrompt(TASK2_ESSAY, null, {})

    const markers = [
      'ACADEMIC REPORT LANGUAGE',
      'Be SELECTIVE',
      'illustrate register only',
      'select the 10 collocations from wording the paragraphs actually use',
      'academic report collocations',
      'Choose selective academic phrases',
      'no time axis',
      'academic report register',
      'Overview exception',
      'no specific figures',
      '2-3 qualitative sentences',
      'overview exactly 2 sentences',
    ]
    for (const marker of markers) {
      assert.ok(!system.includes(marker), `Task 2 system must not contain "${marker}"`)
      assert.ok(!user.includes(marker), `Task 2 user must not contain "${marker}"`)
    }

    assert.ok(
      user.includes('Choose topic-specific phrases: collocations, verb-noun pairs, or expressions particularly useful for this IELTS topic area'),
      'Task 2 collocation rule line must stay exactly as before',
    )
    assert.ok(
      user.includes('then identify 10 topic-related vocabulary collocations from the improved essay.'),
      'Task 2 framing line must stay exactly as before',
    )
    assert.ok(
      system.includes('Select exactly 10 topic-related vocabulary collocations that are highly useful for this IELTS topic'),
      'Task 2 system collocation bullet must stay exactly as before',
    )
  })
})

describe('Task 2 prompt byte-identity gate', () => {
  // The fixture was captured from the pre-change builder (see
  // plans/260814-1338-task-1-improved-essay-academic-report-vocabulary/reports/).
  // Full-string equality below is the machine gate for the "Task 2 output
  // byte-identical" contract: marker assertions alone cannot catch whitespace
  // or newline drift introduced while splitting template literals.
  const snapshot = JSON.parse(
    readFileSync(join(__dirname, 'grading-rewrite-prompt-builder.task2-prompt-snapshot.json'), 'utf8'),
  ) as Record<string, { system: string; user: string }>

  const buildVariant = (name: string): { system: string; user: string } => {
    if (name === 'base') return buildFullEssayRewritePrompt(TASK2_ESSAY, null, {})
    if (name === 'collocation-repair') {
      return buildFullEssayRewritePrompt(TASK2_ESSAY, null, {
        repairIssues: [
          'Rewrite response collocations did not match improved essay: count=2, missing=[alpha collocation; beta collocation]',
        ],
      })
    }
    if (name === 'framework-repair') {
      return buildFullEssayRewritePrompt(TASK2_ESSAY, null, {
        repairIssues: ['Rewrite response framework invalid: word_over_max,body_sentence_count'],
      })
    }
    if (name === 'alignment') {
      return buildFullEssayRewritePrompt(
        TASK2_ESSAY,
        { taskResponse: 6.5, coherenceCohesion: 6.0, lexicalResource: 5.5, grammaticalRange: 6.0 },
        {
          sentenceCorrections: [
            {
              original: 'original-marker-0',
              problem: 'problem-0',
              criterion: 'grammaticalRange',
              rewrite: 'rewrite-marker-0',
            },
          ],
          logicAnalysis: [
            {
              currentLogic: 'current-logic-0',
              problem: 'problem-0',
              recommendedLogic: 'recommended-chain-0',
            },
          ],
        },
      )
    }
    throw new Error(`unknown snapshot variant: ${name}`)
  }

  for (const [name, expected] of Object.entries(snapshot)) {
    it(`keeps the Task 2 ${name} prompt byte-identical to the pre-change capture`, () => {
      const actual = buildVariant(name)

      assert.strictEqual(actual.system, expected.system, 'Task 2 system prompt drifted from pre-change bytes')
      assert.strictEqual(actual.user, expected.user, 'Task 2 user prompt drifted from pre-change bytes')
    })
  }
})
