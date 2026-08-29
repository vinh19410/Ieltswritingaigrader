import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { buildGradingPrompt } from './grading-prompt-builder'
import { TASK1_ERROR_TAXONOMY } from '../ielts-writing-framework/task1-error-taxonomy'
import { TASK2_TR_ERROR_CODES } from '../ielts-writing-framework/task2-tr-error-taxonomy'

const TAXONOMY_OPEN = '=== TASK 1 ERROR TAXONOMY ==='
const TAXONOMY_CLOSE = '=== END TASK 1 ERROR TAXONOMY ==='
const TASK2_TAXONOMY_OPEN = '=== TASK 2 TASK RESPONSE ERROR TAXONOMY ==='
const TASK2_TAXONOMY_CLOSE = '=== END TASK 2 TASK RESPONSE ERROR TAXONOMY ==='

function task1System(): string {
  return buildGradingPrompt('task1', 'bar chart', 'Question?', 'Essay content').system
}

function task2System(): string {
  return buildGradingPrompt('task2', 'opinion', 'Question?', 'Essay content').system
}

describe('buildGradingPrompt', () => {
  describe('task 1 error taxonomy block', () => {
    it('wraps the taxonomy in delimiters', () => {
      const system = task1System()
      assert(system.includes(TAXONOMY_OPEN))
      assert(system.includes(TAXONOMY_CLOSE))
      assert(system.indexOf(TAXONOMY_OPEN) < system.indexOf(TAXONOMY_CLOSE))
    })

    it('carries every taxonomy entry so the module stays the only error-type list', () => {
      const system = task1System()
      const block = system.slice(
        system.indexOf(TAXONOMY_OPEN),
        system.indexOf(TAXONOMY_CLOSE) + TAXONOMY_CLOSE.length,
      )

      for (const entry of TASK1_ERROR_TAXONOMY) {
        assert(block.includes(entry.code), `missing code ${entry.code}`)
        assert(block.includes(entry.viLabel), `missing label for ${entry.code}`)
        assert(block.includes(entry.criterion), `missing criterion for ${entry.code}`)
        assert(block.includes(entry.defaultSeverity), `missing severity for ${entry.code}`)
        assert(block.includes(entry.descriptorAnchor), `missing descriptor anchor for ${entry.code}`)
      }
    })

    it('lists each entry under its own criterion heading', () => {
      const system = task1System()
      const block = system.slice(system.indexOf(TAXONOMY_OPEN), system.indexOf(TAXONOMY_CLOSE))

      for (const entry of TASK1_ERROR_TAXONOMY) {
        const headingIndex = block.indexOf(`## ${entry.criterion}`)
        assert(headingIndex >= 0, `missing heading for ${entry.criterion}`)
        assert(
          block.indexOf(entry.code, headingIndex) > headingIndex,
          `${entry.code} is not listed under ${entry.criterion}`,
        )
      }
    })
  })

  describe('task 2 isolation', () => {
    it('omits the task 1 taxonomy entirely', () => {
      const system = task2System()
      assert(!system.includes(TAXONOMY_OPEN))
      assert(!system.includes(TAXONOMY_CLOSE))
      for (const entry of TASK1_ERROR_TAXONOMY) {
        assert(!system.includes(`**${entry.code}**`), `task 2 leaked task 1 code ${entry.code}`)
      }
    })

    it('carries the Task 2 taskResponse taxonomy with every TR code', () => {
      const system = task2System()
      assert(system.includes(TASK2_TAXONOMY_OPEN))
      assert(system.includes(TASK2_TAXONOMY_CLOSE))
      assert(system.indexOf(TASK2_TAXONOMY_OPEN) < system.indexOf(TASK2_TAXONOMY_CLOSE))
      const block = system.slice(
        system.indexOf(TASK2_TAXONOMY_OPEN),
        system.indexOf(TASK2_TAXONOMY_CLOSE) + TASK2_TAXONOMY_CLOSE.length,
      )
      for (const entry of TASK2_TR_ERROR_CODES) {
        assert(block.includes(`**${entry.code}**`), `missing code ${entry.code}`)
        assert(block.includes(entry.viLabel), `missing label for ${entry.code}`)
        assert(block.includes(entry.defaultSeverity), `missing severity for ${entry.code}`)
        assert(block.includes(entry.descriptorAnchor), `missing descriptor anchor for ${entry.code}`)
      }
      assert(block.includes('## taskResponse'))
    })

    it('keeps the task 1 taxonomy block out of the task 2 block and vice versa', () => {
      const task1 = task1System()
      assert(!task1.includes(TASK2_TAXONOMY_OPEN))
      for (const entry of TASK2_TR_ERROR_CODES) {
        assert(!task1.includes(`**${entry.code}**`), `task 1 leaked TR code ${entry.code}`)
      }
    })

    it('keeps the same taxonomy-to-sub-criteria spacing for both tasks', () => {
      // Both prompts interpolate the per-task taxonomy block identically before
      // the sub-criteria header.
      assert(task1System().includes('=== END TASK 1 ERROR TAXONOMY ===\n\n=== SUB-CRITERIA KEYS ==='))
      assert(
        task2System().includes(
          '=== END TASK 2 TASK RESPONSE ERROR TAXONOMY ===\n\n=== SUB-CRITERIA KEYS ===',
        ),
      )
    })

    it('keeps the surrounding rubric sections intact', () => {
      const system = task2System()
      assert(system.includes('=== OFFICIAL BAND DESCRIPTORS ==='))
      assert(system.includes('=== END BAND DESCRIPTORS ==='))
      assert(system.includes('=== SUB-CRITERIA KEYS ==='))
    })
  })

  describe('task 1 feedback guidance enrichment', () => {
    it('instructs overview-quality foregrounding of salient features', () => {
      const system = task1System()
      assert(system.includes('foreground'))
      assert(system.includes('salient'))
    })

    it('does not turn a weak-but-present overview into MISSING_OVERVIEW', () => {
      const system = task1System()
      assert(system.includes('do NOT raise a MISSING_OVERVIEW'))
    })

    it('instructs body grouping by shared trend with a counter-trend exception split', () => {
      const system = task1System()
      assert(system.includes('group'))
      assert(system.includes('same trend'))
      assert(system.includes('exception'))
    })

    it('accepts present simple on a chart with no time reference', () => {
      const system = task1System()
      assert(system.includes('no time reference'))
      assert(system.includes('present simple'))
      assert(system.includes('do NOT flag a TENSE'))
    })

    it('keeps the locked single-timepoint COMPARISON rule', () => {
      const system = task1System()
      assert(/SINGLE time point[\s\S]*require category grouping and COMPARISON language/.test(system))
    })

    it('leaves the task 2 system prompt free of task 1 guidance', () => {
      const system = task2System()
      for (const literal of ['foreground', 'salient', 'same trend', 'no time reference', 'do NOT flag a TENSE']) {
        assert(!system.includes(literal), `task 2 leaked guidance literal: ${literal}`)
      }
      assert(system.includes('=== SUB-CRITERIA KEYS ==='))
    })
  })

  describe('strictness calibration', () => {
    it('carries the evidence-keyed cap table with a NO_MATCH row for both tasks', () => {
      for (const system of [task1System(), task2System()]) {
        assert(system.includes('EVIDENCE-KEYED CAP TABLE'))
        assert(system.includes('NO MATCH'))
        assert(system.includes('<= 5'))
        assert(system.includes('never cap below 7 for this flaw alone'))
        assert(system.includes('Do NOT invent a flaw to apply a cap.'))
      }
    })

    it('keeps the CC/LR/GRA conditional caps untouched', () => {
      for (const system of [task1System(), task2System()]) {
        assert(system.includes('Keep Grammatical Range & Accuracy at band 6 or below'))
        assert(system.includes('Keep Coherence & Cohesion at band 6 or below'))
        assert(system.includes('Keep Lexical Resource at band 6 or below'))
      }
      // The old one-line shared TA/TR cap is gone — replaced by the cap table.
      for (const system of [task1System(), task2System()]) {
        assert(!system.includes('Keep Task Response/Achievement at band 6 or below'))
      }
    })

    it('adds the band 6/7 boundary rule with the flaws band 7 tolerates', () => {
      for (const system of [task1System(), task2System()]) {
        assert(system.includes('BAND 6/7 BOUNDARY'))
        assert(system.includes('EXCEPT the flaws'))
        assert(system.includes('a tendency to over-generalise'))
      }
    })

    it('adds the error-count linking rule so counts alone never lower a band', () => {
      for (const system of [task1System(), task2System()]) {
        assert(system.includes('ERROR COUNT LINKING'))
        assert(system.includes('error COUNT alone never lowers a band'))
      }
    })

    it('replaces the hard error count cap with the two-way norm and gate', () => {
      for (const system of [task1System(), task2System()]) {
        assert(!system.includes('up to 10'))
        assert(system.includes('8-20 distinct, verifiable issues'))
        assert(system.includes('never fabricate an issue to reach any count'))
        assert(system.includes('Never omit a genuine, verifiable issue to stay below any count'))
      }
    })

    it('renders the Task Achievement sweep only for task 1', () => {
      const task1 = task1System()
      const task2 = task2System()
      assert(task1.includes('TASK ACHIEVEMENT SWEEP'))
      assert(!task1.includes('TASK RESPONSE SWEEP'))
      assert(task1.includes('Is an overview present that summarises selected main features'))
      assert(!task1.includes('Is an overview present and supported by data?'))
      assert(task1.includes('Do not raise INCOMPLETE_OVERVIEW'))
      assert(task1.includes('Do not deduct Task Achievement'))
      assert(task1.includes('solely because the student put figures in the overview'))
      assert(task1.includes('Are specific figures/data reported in the body'))
      assert(!task2.includes('TASK ACHIEVEMENT SWEEP'))
    })

    it('renders the Task Response sweep only for task 2', () => {
      const task1 = task1System()
      const task2 = task2System()
      assert(task2.includes('TASK RESPONSE SWEEP'))
      assert(task2.includes('Is the question type handled correctly'))
      assert(!task2.includes('TASK ACHIEVEMENT SWEEP'))
      assert(!task1.includes('TASK RESPONSE SWEEP'))
    })

    it('quotes the May 2023 canonical wording for TA/TR descriptors', () => {
      assert(
        task1System().includes('A relevant overview is attempted. Information is appropriately selected and supported using figures/data'),
      )
      assert(task1System().includes('The recounting of detail is mainly mechanical'))
      assert(
        task2System().includes('the conclusions drawn may be unclear, unjustified or repetitive'),
      )
      assert(task2System().includes('The main parts of the prompt are incompletely addressed'))
      // Old-variant wording must be gone from the TA/TR blocks.
      assert(!task1System().includes('recounts detail mechanically with no clear overview'))
      assert(!task2System().includes('Addresses all parts of the task'))
    })
  })

  describe('json output contract', () => {
    it('still demands raw JSON for both tasks', () => {
      assert(task1System().includes('Return ONLY valid JSON'))
      assert(task2System().includes('Return ONLY valid JSON'))
    })

    it('asks task 1 for errorType and severity on every error example', () => {
      const system = task1System()
      assert(system.includes('"errorType": "SVA"'))
      assert(system.includes('"severity": "critical"'))
      assert(
        system.includes(
          'every error example MUST include "errorType" (taxonomy code) and "severity"',
        ),
      )
    })

    it('requires task 2 taskResponse errors to carry a TR taxonomy errorType', () => {
      const system = task2System()
      // The old template said errorType was optional for Task 2 — that
      // contradicted the structured enforcement, so the string must be gone.
      assert(!system.includes('optional for Task 2'))
      assert(
        system.includes(
          '"errorType": "<required TR taxonomy code when criterion is taskResponse; omit otherwise>"',
        ),
      )
      assert(
        system.includes(
          'every error example whose "criterion" is "taskResponse" MUST include "errorType"',
        ),
      )
      // Free-text criteria stay free: the model is not forced to invent codes
      // for CC/LR/GRA flaws.
      assert(system.includes('omit otherwise'))
    })
  })

  describe('task 2 examiner feedback blocks', () => {
    it('instructs task 2 to emit the logic-chain and sentence-correction tables', () => {
      const system = task2System()
      assert(system.includes('logicAnalysis'))
      assert(system.includes('sentenceCorrections'))
      // JSON template must carry both keys so the model has an exact shape to fill.
      assert(system.includes('"logicAnalysis": ['))
      assert(system.includes('"sentenceCorrections": ['))
      // Both are mandatory for task 2.
      assert(system.includes('you MUST include a non-empty "logicAnalysis" array'))
    })

    it('instructs task 2 to classify each reasoning gap with a flawType label', () => {
      const system = task2System()
      // Instruction names the field and the fixed eight-label taxonomy.
      assert(system.includes('flawType'))
      assert(system.includes('Hasty Generalization'))
      assert(system.includes('Either/Or Fallacy'))
      // JSON template carries the field so the model has an exact shape to fill.
      assert(system.includes('"flawType":'))
    })

    it('states the DRY boundary against span-level errors', () => {
      const system = task2System()
      assert(system.includes('DRY BOUNDARY'))
    })

    it('orders logicAnalysis before sentenceCorrections and aligns TR sentences to their chains', () => {
      const system = task2System()
      // logicAnalysis must be produced first so the two tables stay consistent.
      assert(system.includes('Produce this logicAnalysis table FIRST'))
      // A TR-tagged sentence correction must realize the matching recommendedLogic chain.
      assert(system.includes('TR ALIGNMENT'))
      assert(system.includes('recommendedLogic'))
      // Grammar/lexis/cohesion fixes must stay linguistic — not forced into a logic chain.
      assert(system.includes('do NOT force a reasoning chain onto them'))
      assert(system.includes('Never relabel a grammar/lexis fix as "taskResponse"'))
    })

    it('keeps the two examiner blocks out of the task 1 prompt', () => {
      const system = task1System()
      // The JSON template must not carry the task 2 keys for task 1...
      assert(!system.includes('"logicAnalysis": ['))
      assert(!system.includes('"sentenceCorrections": ['))
      // ...but task 1 is explicitly told not to emit them.
      assert(system.includes('Task 1 must NOT include "logicAnalysis" or "sentenceCorrections"'))
    })
  })

  describe('task 2 logic analysis anchoring rules', () => {
    it('requires a verbatim essayQuote anchor of at most 18 words', () => {
      const system = task2System()
      assert(system.includes('essayQuote'))
      assert(system.includes('verbatim'))
      assert(system.includes('18 words'))
      // JSON template carries the key so the model has an exact shape to fill.
      assert(system.includes('"essayQuote":'))
    })

    it('bans generic noun chains with a WRONG/RIGHT example', () => {
      const system = task2System()
      assert(system.includes('WRONG:'))
      assert(system.includes('RIGHT:'))
      assert(system.includes('Human reliance on food and products → Cannot change actions → Continued environmental impact'))
    })

    it('ties the problem field to the essay question in beginner Vietnamese', () => {
      const system = task2System()
      assert(system.includes('Đề bài hỏi'))
    })

    it('requires the before/after comparison fields in rules and JSON template', () => {
      const system = task2System()
      assert(system.includes('whatChanged'))
      assert(system.includes('whyClearer'))
      assert(system.includes('"whatChanged":'))
      assert(system.includes('"whyClearer":'))
    })

    it('keeps essayQuote spans from duplicating error-example and sentence-correction quotes', () => {
      const system = task2System()
      assert(system.includes('already quoted in errors[]'))
    })

    it('forbids reusing the few-shot example text for real essays', () => {
      const system = task2System()
      assert(system.includes('never reuse the example'))
    })

    it('prefers fewer fully-filled entries when the JSON risks running long', () => {
      const system = task2System()
      assert(system.includes('prefer 3 fully-filled logicAnalysis entries over 5 truncated ones'))
    })

    it('keeps the anchoring tokens and JSON keys out of the task 1 prompt', () => {
      const system = task1System()
      for (const literal of ['essayQuote', 'whatChanged', 'whyClearer', '"logicAnalysis": [']) {
        assert(!system.includes(literal), `task 1 leaked logic anchoring literal: ${literal}`)
      }
      // The prohibition line intentionally names "logicAnalysis" — it must survive.
      assert(system.includes('Task 1 must NOT include "logicAnalysis" or "sentenceCorrections"'))
    })

    it('keeps the sentenceCorrections rules verbatim inside the shared task 2 constant', () => {
      const system = task2System()
      assert(
        system.includes(
          'Select the MOST IMPACTFUL sentences (heaviest effect on band), at most 8, ranked by severity. Do NOT correct every sentence — a band-6 learner must not be overwhelmed.',
        ),
      )
      assert(
        system.includes(
          'TR ALIGNMENT: for any sentenceCorrection whose "criterion" is "taskResponse" (a TR-tagged sentence), its "rewrite" MUST realize the missing bridge/effect named in the matching "recommendedLogic" chain above — the sentenceCorrections and logicAnalysis tables must agree, not contradict. Never relabel a grammar/lexis fix as "taskResponse" just to attach a logic chain.',
        ),
      )
      assert(
        system.includes(
          'DRY BOUNDARY: sentenceCorrections rewrites WHOLE sentences for the heaviest problems; errors[] stays span-level (isolated grammar/lexis spans). Never surface the same fix in both — if a span is already in errors[], do not repeat it as a sentenceCorrection unless the whole sentence needs restructuring for a different reason.',
        ),
      )
    })
  })

  describe('paragraph feedback task gating', () => {
    it('asks task 1 for paragraphFeedback guidance, labels, JSON template, and rules', () => {
      const system = task1System()
      // Guidance block present
      assert(system.includes('Also provide paragraph-level feedback'))
      assert(system.includes('return at least 2 paragraphFeedback entries'))
      assert(system.includes('introduction, overview, body1, body2'))
      // JSON template fragment present
      assert(system.includes('"paragraphFeedback": ['))
      // Rules bullet requiring entries present
      assert(system.includes('add one paragraphFeedback entry'))
      // Body comment data grounding: figures anchored to what the paragraph reports
      assert(system.includes('MUST name at least one actual figure'))
      assert(system.includes('at most 60 words'))
      assert(system.includes('missing data'))
    })

    it('omits the paragraphFeedback guidance, JSON template, and entry rule from task 2', () => {
      const system = task2System()
      assert(!system.includes('Also provide paragraph-level feedback'))
      assert(!system.includes('return at least 2 paragraphFeedback entries'))
      assert(!system.includes('"paragraphFeedback": ['))
      assert(!system.includes('add one paragraphFeedback entry'))
      assert(!system.includes('MUST name at least one actual figure'))
    })

    it('explicitly bans paragraphFeedback in the task 2 rules', () => {
      const system = task2System()
      assert(system.includes('Task 2 must NOT include "paragraphFeedback"'))
    })

    it('still requires logicAnalysis and sentenceCorrections for task 2 after removing PF', () => {
      const system = task2System()
      assert(system.includes('you MUST include a non-empty "logicAnalysis" array'))
      assert(system.includes('"sentenceCorrections"'))
    })
  })

  describe('output script constraint', () => {
    const SCRIPT_RULE =
      '- All feedback text must use only Latin script (Vietnamese with diacritics or English), digits, and standard punctuation. Do NOT include Hebrew, Arabic, Cyrillic, Greek, Devanagari, Thai, Hangul, Japanese kana, or CJK ideographs anywhere in the output.'

    it('includes the script-constraint rule for task 1', () => {
      assert(task1System().includes(SCRIPT_RULE))
    })

    it('includes the script-constraint rule for task 2', () => {
      assert(task2System().includes(SCRIPT_RULE))
    })
  })
})
