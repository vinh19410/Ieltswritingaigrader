---
title: "Phase 2: Prompt guidance enrichment"
status: todo
---

# Phase 2: Prompt guidance enrichment

## Overview

Enrich `TASK_1_FEEDBACK_GUIDANCE` (`grading-prompt-builder.ts:132-139`) with three teacher-derived rules so the model grades overview quality, body grouping, and chart tense like a real teacher — WITHOUT changing severity schema, WITHOUT hardcoding past tense, and WITHOUT touching Task 2. The const is interpolated only in the `isTask1` branch of the results-guidance ternary (`grading-prompt-builder.ts:276`); the Task 2 `else` branch is untouched, so Task 2 output must stay byte-identical.

## Files

- Modify: `apps/api/src/grading/grading-prompt-builder.ts` — ONLY the `TASK_1_FEEDBACK_GUIDANCE` template literal (lines 132-139). Do not edit the taxonomy renderer, the Task 2 branch, or the JSON contract.
- Modify: `apps/api/src/grading/grading-prompt-builder.test.ts` — add Task 1 guidance-content assertions + a Task 2 byte-identity guard.

Read-only context: existing regression anchor `apps/api/src/grading/grading.service.spec.ts:381` asserts `/SINGLE time point .* require category grouping and COMPARISON language/` — the edit MUST preserve that substring.

## Tests first (TDD)

Add to `apps/api/src/grading/grading-prompt-builder.test.ts` a new `describe('task 1 feedback guidance enrichment')`:

1. `it('instructs overview-quality foregrounding')` — task1 system includes a phrase asserting the overview must foreground 2-3 salient features (highest/lowest, counter-trend exception). Assert on a stable literal substring you introduce, e.g. `system.includes('foreground')` AND `system.includes('salient')`.
2. `it('does not turn a weak-but-present overview into MISSING_OVERVIEW')` — assert the guidance contains an explicit instruction that a present-but-poorly-foregrounded overview is a WEAKNESS, not a `MISSING_OVERVIEW` error. Assert substring includes both `MISSING_OVERVIEW` and a negation cue you author (e.g. `do NOT raise MISSING_OVERVIEW`).
3. `it('instructs body grouping by shared trend with counter-trend exception split')` — assert substrings: `group` + `same-trend`/`same trend` and `exception`.
4. `it('accepts present simple on a chart with no time reference')` — assert substrings: `no time reference` and `present simple` and a `TENSE` negation cue (e.g. `do NOT flag TENSE`).
5. `it('keeps the locked single-timepoint COMPARISON rule')` — regression: `system` still matches `/SINGLE time point .* require category grouping and COMPARISON language/` (mirror `grading.service.spec.ts:381`).

Task 2 byte-identity guard (critical):
6. `it('leaves the task 2 system prompt free of task 1 guidance')` — `task2System()` must NOT include any of the new literals (`foreground`, `no time reference`, `same-trend`, etc.) and must still include `'\n\n\n=== SUB-CRITERIA KEYS ==='` (existing spacing guard at test line 67). This confirms new lines landed only inside the `isTask1` const.

Run (expect new cases RED): `pnpm --filter @writebuddy/api test`

## Implementation steps

Append three bullet lines to the `TASK_1_FEEDBACK_GUIDANCE` template (inside the existing backtick block, keeping the leading `SCOPE:` map/process caveat and the trailing newline intact). Suggested additions (author exact wording; keep the asserted substrings above stable):

1. Overview quality: "Overview quality: a strong overview must FOREGROUND 2-3 salient features (the highest and lowest categories, and any counter-trend exception). If an overview is present but does not foreground these salient features, treat it as a WEAKNESS in Task Achievement — do NOT raise a MISSING_OVERVIEW error (that code is only for a genuinely absent overview)."
2. Body grouping: "Body grouping: group categories that share the same trend into one body paragraph, and split any counter-trend exception into its own group. When the essay lists categories in isolation or mixes trends, cite it in weaknesses and show the correct grouping."
3. Timeless tense: "Chart tense: if the visual has NO time reference (no years/dates/periods), present simple is acceptable — do NOT flag a TENSE error merely because past tense is absent. Only flag TENSE when a genuine tense error occurs relative to the chart's actual time frame."

Preserve: the `SINGLE time point ... COMPARISON language` line (do not reword), the map/process `SCOPE` caveat, the subject-variety line, and the trailing `\n`.

## Success criteria (verifiable)

- [ ] `buildGradingPrompt('task1',...).system` contains overview-quality (foreground salient + MISSING_OVERVIEW negation), body-grouping (group same-trend + split exception), and timeless-tense (no time reference + present simple + TENSE negation) instructions.
- [ ] `buildGradingPrompt('task2',...).system` is byte-identical to pre-change: contains none of the new literals and preserves `\n\n\n=== SUB-CRITERIA KEYS ===` (existing test line 67 stays green).
- [ ] `grading.service.spec.ts:381` COMPARISON-language regex still matches (unchanged).
- [ ] `pnpm --filter @writebuddy/api test` + `pnpm --filter @writebuddy/api typecheck` pass.

## Risk & rollback

- Risk (Med×Med): guidance is a behavioral prompt change — tests assert the TEXT is present, not model behavior. True behavioral validation (no spurious TENSE flag; comparative flagged not as OTHER) is confirmed empirically in Phase 4 calibration on the teacher sample. State this as a known test limitation.
- Risk (Low×High): accidental edit leaking into the Task 2 branch. Mitigated by test #6 byte-identity guard + the existing spacing guard.
- Risk (Low×Low): longer prompt → small token/cost/latency increase (~3 lines). Acceptable.
- Rollback: revert the three appended lines in the const + remove the added tests. Task 2 branch never changed.
