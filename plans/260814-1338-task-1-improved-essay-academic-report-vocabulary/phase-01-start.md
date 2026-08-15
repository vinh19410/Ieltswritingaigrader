---
phase: 1
title: "Task 1 academic report vocabulary guidance in rewrite prompt"
status: pending
priority: P1
effort: ""
dependencies: []
---

# Phase 1: Task 1 academic report vocabulary guidance in rewrite prompt

## Overview

Implement the Task 1 collocation-selection guidance in `buildFullEssayRewritePrompt()` (system + user prompts, `isTask1`-gated) and extend the prompt-builder test file with assertions on the new guidance strings. Prompt-only; no contracts/validation/UI change.

## Requirements

- Functional:
  - Task 1 SYSTEM prompt replaces the unified collocation-selection bullet (currently line 249 of `apps/api/src/grading/grading-rewrite-prompt-builder.ts`: "Select exactly 10 topic-related vocabulary collocations that are highly useful for this IELTS topic. Prioritize collocations that are topic-specific (not just general academic), ...") with a Task 1-specific rule requiring: (i) SELECTIVE — precise high-value items only, exclude everyday topic words the student already knows and generic filler; (ii) ACADEMIC register (formal report style); (iii) COMPARISON/REPORT language focus. Block keeps "exactly 10" and "must appear verbatim in the combined paragraph content". The block's example phrases are register illustrations only — include an explicit guard ("these examples illustrate register only; never reuse them unless the visual's data supports each phrase") so the verbatim-in-paragraphs constraint does not converge every Task 1 rewrite onto the same canned collocations.
  - Task 1 USER prompt line 276 ("then identify 10 topic-related vocabulary collocations from the improved essay.") gets a Task 1 ternary variant (e.g. "then identify 10 academic report collocations from the improved essay.") — the surviving "topic-related" framing directly conflicts with the new selective/academic guidance inside the same user prompt. Task 2 keeps the exact current line, byte-identical.
  - REPAIR PATH (Task 1-aware): collocation repair instructions — the `describeCollocationRepairs` requirement lines (lines 92-105) and the user-prompt repair line "Keep the same paragraph wording and choose 10 replacement collocation phrases that are copied exactly, character-for-character, from that wording" (~line 283) — must carry the selective/academic constraint for Task 1 (e.g. "choose the 10 highest-value academic comparison/report phrases from that wording"). Without this, any Task 1 generation that hits the single repair attempt returns generic vocabulary, silently undoing the feature for repaired traffic. Task 2 repair prompts stay byte-identical via the same `isTask1` gating.
  - One unified Task 1 block with type-aware hint lines — mirror `buildGenerationRules` branching style (`apps/api/src/ielts-writing-framework/ielts-writing-framework.ts:27-42`, uses `normalizeWritingQuestionType` + `includes('map')` / `includes('process')`, chart as fallback). NO separate per-type prompt variants; only the hint line varies by type:
    - chart (fallback branch): trend language for time-series (e.g. "rose steadily", "peaked at") AND comparison/proportion language for static data (e.g. "accounted for the largest proportion", "by contrast", "twice as many") — pick by time-series evidence, mirroring framework else-branch wording. The chart hint must also carry the no-time-axis escape ("if the visual has no time axis, use only comparison/proportion language") because `table`, `mixed`, and `unknown` essay types (all valid `TASK1_ESSAY_TYPES` values, `packages/contracts/src/grading-contracts.ts:14-22`) fall into this branch and static tables must not be pushed toward trend claims.
    - map: spatial-change language (e.g. "was converted into", "relocated")
    - process: stage language (e.g. "begins with", "undergoes")
  - Task 1 USER prompt "Rules for topicCollocations": Task 1 variant of line 313 ("Choose topic-specific phrases: collocations, verb-noun pairs, or expressions particularly useful for this IELTS topic area") carrying the same selective/academic/comparison-report guidance — current wording directly conflicts with the goal.
  - LEXICON CONSISTENCY (critical): Task 1-only line instructing the REWRITE ITSELF to prefer this academic comparison/report language in the essay body, so the selected phrases are drawn from wording the paragraphs actually contain. The consistency clause itself ("select the 10 collocations from wording the paragraphs actually use") is a hard requirement; the register preference is a prioritize-clause ("where the source data supports it") so it does not force fabricated academic wording into a realistic-student-voice rewrite (existing rules at prompt-builder lines 220 "realistic student voice" and 225 "do NOT add statistics/claims not present" — see Risks). Without the consistency clause, collocation guidance and essay text diverge and generations fail validation: matching is case-insensitive, whitespace-normalized substring (`improvedEssayCollocationPhraseMatchesRewrite`, `packages/contracts/src/improved-essay-collocation-alignment.ts:27-35`); the generation-time repair loop is driven by `prepareImprovedEssayCollocationsForRewrite` (`:37-59`) via `apps/api/src/grading/grading-generated-rewrite-response.ts:121` (`code: 'collocation_mismatch'`; partial matches reject the whole response, `:110-117`).
- Non-functional:
  - ALL Task 2 prompt output byte-identical (system + user) — extract current line 249 / line 313 / line 276 text verbatim into the Task 2 branch of each ternary. Byte-identity is enforced by a machine gate, not manual diff: a dedicated test asserts literal equality of the full pre-change Task 2 system and user prompts (captured before the change) against the post-change output for the same `TASK2_ESSAY` fixture (step 8).
  - Unchanged: exactly 10 collocations; verbatim-in-paragraphs rule; IPA rules (real IPA, one slash pair, British preference, lines 314-318); meaningVi under 12 words (line 319); upgradedBands rules; wordCount rule.

## Architecture

- Data flow: `grading-rewrite-generation.ts:80` (sole production caller) passes `options.essaySubmission` → builder reads `essay.task` (`isTask1`, line 195) + `essay.type` → interpolated into system/user template strings → returned to caller → consumed by LLM. Eval surface `apps/api/src/grading-evals/call-writing-framework-surface.ts:105` calls the same builder — inherits the change with no code edit.
- Implementation shape: keep single template literal. For line 249, interpolate `${isTask1 ? buildTask1CollocationSelectionRule(essay.type) : TASK_2_COLLOCATION_RULE}` where `TASK_2_COLLOCATION_RULE` is the exact current bullet text (byte-identical Task 2). Same ternary pattern for user line 313. Small local helper for the type-aware hint line mirrors `buildGenerationRules`'s 3-way branch; do NOT export new symbols unless tests need them (they do not — tests assert on prompt strings).
- Illustrative Task 1 system block wording (implementer may adapt English, must keep the three selection dimensions + hint examples + example guard):
  ```
  - Select exactly 10 vocabulary collocations for the rewrite using ACADEMIC REPORT LANGUAGE rather than everyday topic words. Be SELECTIVE: only precise, high-value items — exclude everyday topic vocabulary the student already knows and generic filler phrases. Favor COMPARISON/REPORT language (comparing, contrasting, proportion, change) over generic topic nouns. Each collocation must appear verbatim in the combined paragraph content. Type-appropriate examples (illustrate register only — never reuse an example unless the visual's data supports that phrase): <chart: "rose steadily", "peaked at" for time series; "accounted for the largest proportion", "by contrast", "twice as many" for static data — pick by the visual's evidence, and if the visual has no time axis use only comparison/proportion language | map: "was converted into", "relocated" | process: "begins with", "undergoes">.
  ```
- Illustrative lexicon-consistency line (Task 1 system, inside the existing isTask1 branch region lines 221-225 or adjacent to the selection rule):
  ```
  - Write the Task 1 rewrite itself in academic comparison/report language where the source data supports it — select the 10 collocations from wording the paragraphs actually use, so the report vocabulary and the essay text stay consistent.
  ```

## Related Code Files

- Modify: `apps/api/src/grading/grading-rewrite-prompt-builder.ts` (system collocation bullet line 249; Task 1 branch region lines 221-225 for lexicon line; user framing line 276; user rule line 313; collocation repair guidance in `describeCollocationRepairs` lines 92-105 and user repair line ~283)
- Modify: `apps/api/src/grading/grading-rewrite-prompt-builder.test.ts` (extend, see steps)
- Read-only reference: `apps/api/src/ielts-writing-framework/ielts-writing-framework.ts` (branching pattern to mirror, lines 23-42), `packages/contracts/src/improved-essay-collocation-alignment.ts` (substring validation motivating the lexicon-consistency rule), `apps/api/src/grading/grading-rewrite.service.test.ts` (calls builder directly 9x incl. Task 1 prompt tests at :139/:205 — must stay green)
- No create/delete files. No changes under `packages/contracts`, web apps, or validation logic.

## Implementation Steps

1. In `grading-rewrite-prompt-builder.ts`, extract current line 249 bullet text verbatim into a `TASK_2_COLLOCATION_RULE` constant; Task 2 output stays byte-identical.
2. Add local helper (e.g. `buildTask1CollocationSelectionRule(type)`) producing the unified Task 1 selection block with type-aware hint line via `normalizeWritingQuestionType` + map/process/chart branching. Add `normalizeWritingQuestionType` to the existing import from `../ielts-writing-framework/ielts-writing-framework` (current import at lines 3-7 covers `buildGenerationRules`, `describeWritingStructureRepairs`, `serializeUntrustedWritingData` only; `normalizeWritingQuestionType` is exported at `ielts-writing-framework.ts:23`).
3. Interpolate ternary at the line-249 position: Task 1 gets the new block, Task 2 the constant.
4. Add the Task 1 lexicon-consistency line to the system prompt Task 1 region (so it is absent from Task 2 output).
5. In the USER prompt "Rules for topicCollocations" (line 313), ternary: Task 1 variant with selective/academic/comparison-report guidance; Task 2 keeps the exact current "Choose topic-specific phrases: ..." line.
5b. In the USER prompt framing line 276 ("then identify 10 topic-related vocabulary collocations from the improved essay."), ternary: Task 1 variant ("identify 10 academic report collocations from the improved essay"); Task 2 keeps the exact current text.
5c. Make collocation repair guidance Task 1-aware: in the user-prompt repair line (~283) and in the `describeCollocationRepairs` collocation requirement lines (92-105), the Task 1 variant instructs choosing the highest-value academic comparison/report phrases from the unchanged wording (the wording already follows the new guidance). Task 2 repair text byte-identical. Note: repair requirements only render when a repair is requested, so gate via the same `isTask1` reach (pass through or branch inside the builder).
6. Extend `grading-rewrite-prompt-builder.test.ts` (node:test + `node:assert/strict`, fixtures at lines 6-18; add `TASK1_MAP_ESSAY` type `'map'`, `TASK1_PROCESS_ESSAY` type `'process'`, and `TASK1_TABLE_ESSAY` type `'table'` fixtures). New `describe('Task 1 academic report vocabulary guidance')` with cases:
   - Task 1 (chart `TASK1_ESSAY`) system contains: selective marker (e.g. "SELECTIVE" or "high-value"), academic-register marker (e.g. "academic report"), comparison/report marker (e.g. "comparison" + "report language"), trend example "rose steadily", proportion example "accounted for the largest proportion", and the example guard ("illustrate register only")
   - Type-aware hints are asserted one-way, not "whatever the helper emits": map system MUST contain "was converted into" AND MUST NOT contain "rose steadily"; process system MUST contain "undergoes" AND MUST NOT contain "rose steadily"; table system MUST contain the no-time-axis clause ("no time axis") and the comparison/proportion example
   - Task 1 system contains lexicon-consistency marker (distinctive substring of the new line)
   - Task 1 system still contains "exactly 10" and the verbatim requirement ("verbatim")
   - Task 1 user contains the new Task 1 rules line and the new framing variant at 276; Task 1 user still contains "copied verbatim from the combined paragraph content" and "/fəˈnet.ɪk/" and "under 12 words"
   - Task 1 collocation repair prompt (builder invoked with a collocation repair) carries the academic-report replacement instruction; the same repair prompt for Task 2 keeps "copied exactly, character-for-character"
   - Task 2 (`TASK2_ESSAY`) system and user contain NONE of the new Task 1 marker strings; Task 2 user still contains the exact original line "Choose topic-specific phrases: collocations, verb-noun pairs, or expressions particularly useful for this IELTS topic area" and the exact original framing at 276
   - Task 1 system no longer contains the replaced generic bullet fragment "highly useful for this IELTS topic"
7. Run focused test: `cd apps/api && node --import tsx --test src/grading/grading-rewrite-prompt-builder.test.ts` (repo uses node:test via tsx, not vitest — verified in `apps/api/package.json` scripts).
8. Task 2 byte-identity machine gate: BEFORE editing the builder, capture the full `system` and `user` prompt strings for `TASK2_ESSAY` (e.g. a small `node --import tsx -e` dump writing both to files under `reports/` or embedding as fixtures). After the change, add a test asserting strict equality (`assert.strictEqual` of full strings, or sha256 of each) between the captured pre-change output and the current builder output for the same fixture. This survives rebases against the overlapping plan `260728-1435` where marker `includes` assertions cannot.

## Success Criteria

- [x] Task 1 system/user prompts carry selective + academic + comparison/report guidance with type-aware hint lines (chart/map/process, incl. table/no-time-axis clause)
- [x] Task 1 prompts carry the lexicon-consistency (rewrite-body) line; example-guard present
- [x] Task 1 repair-path collocation guidance carries the academic-report constraint; Task 2 repair text unchanged
- [x] Task 2 system + user prompts byte-identical, enforced by full-string equality gate (step 8)
- [x] Task 1 prompts still enforce exactly-10, verbatim, IPA, meaningVi rules
- [x] Focused prompt-builder test file passes

## Risk Assessment

- Risk: new Task 1 wording pushes collocations away from paragraph wording → `collocation_mismatch`. Corrected failure model: there is NO repair loop — `runValidatedWritingGeneration` allows exactly one repair attempt then throws (`apps/api/src/ielts-writing-framework/validated-writing-generation.ts:36,72-73`), and `parseGeneratedRewriteResponse` rejects the WHOLE rewrite when any of the 10 phrases mismatches (`apps/api/src/grading/grading-generated-rewrite-response.ts:110-117`). Failure impact = the user receives NO improved essay for that submission (not "an extra LLM call"). Mitigation: lexicon-consistency line is mandatory (step 4) with the hard "select the 10 collocations from wording the paragraphs actually use" clause; Task 1-aware repair guidance (step 5c) rescues the single repair attempt; post-deploy, monitor `collocation_mismatch` failureCode volume in rewrite logs (`grading-rewrite-generation.ts:141-148` logs failureCode to ai_usage_logs) — if Task 1 mismatch rate grows materially vs baseline, iterate prompt wording first, never validation.
- Risk: register mandate conflicts with existing "realistic student voice" (line 220) and "do NOT add statistics/claims not present" (line 225) rules on weak/static-data essays. Mitigation: illustrative lexicon-consistency line words register as a prioritize-clause ("where the source data supports it"); the consistency clause (collocations drawn from actual paragraph wording) stays hard.
- Risk: canned-example convergence — fixed example phrases + verbatim constraint invite the model to lift the examples themselves. Mitigation: explicit "illustrate register only — never reuse unless the visual's data supports that phrase" guard in the block.
- Risk: hint examples leak into Task 2 or distort structure limits. Mitigation: Task 2 absence assertions + full-string byte-identity gate (step 6/8); change adds no word-count/structure instructions.
- Rollback: single-file revert (`git revert` of the commit); no migration, no persisted data, no contract change.
- Assumption watch: `normalizeWritingQuestionType` exported (verified `ielts-writing-framework.ts:23`). If import shape differs at implementation time, inline the same normalization locally — same behavior.
