---
phase: 2
title: "Update Tests and Fixtures"
status: completed
priority: P1
dependencies: [1]
---

# Phase 2: Update Tests and Fixtures

## Overview

Update `apps/api/src/grading/grading.service.spec.ts` assertions so they
match the new prompt content from Phase 1, and run the full API test suite
to confirm no regressions.

## Requirements

- Functional:
  - **Breaking assertion (found during Whole-Plan Consistency Sweep):** the
    existing test `should request enriched grading fields without hard
    feedback word caps` (grading.service.spec.ts:162-164) currently asserts
    `assert.match(system, /exactly 2 specific strengths/)`,
    `/exactly 2 specific weaknesses/`, and `/exactly 2 actionable improvement
    tips/`. Phase 1's Validation Session 1 decision changes this wording from
    `exactly 2` to `at least 2` (no cap). These three assertions WILL FAIL
    after Phase 1 lands unless updated here. Replace with
    `assert.match(system, /at least 2 specific strengths/)`,
    `/at least 2 specific weaknesses/`, `/at least 2 actionable improvement
    tips/` (or whatever exact phrase Phase 1 lands on — read the file after
    Phase 1 completes and match its literal wording, don't guess).
    <!-- Updated: Validation Session 1 - propagated from Phase 1's "exactly 2"
    -> "at least 2" decision -->
  - Existing `assert.doesNotMatch(system, /Keep each description under 35
    words/)` and `assert.doesNotMatch(system, /Keep every strengths\/
    weaknesses\/suggestions item under 20 words/)` (lines 169-170) already
    encode the target state and should keep passing once Phase 1 removes
    those lines. No change needed to these two specific lines.
  - Add a new assertion (or extend the existing "enriched grading fields"
    test) confirming a quote requirement is now present, e.g. matching text
    for "quoted phrase copied verbatim from the essay" in the strengths/
    weaknesses instruction.
  - No fixture change needed for `subCriteria` decimal-vs-integer: the
    `mockAIResponse.taskResponse.subCriteria.positionClarity` fixture value
    (`7.5`) stays valid because `subCriteriaSchema`
    (`packages/contracts/src/grading-contracts.ts:43`) is `z.number()` with
    no integer constraint — the "integers only" rule from Phase 1 is a
    prompt instruction to the AI, not a schema-level restriction, so this
    fixture requires no edit.
  - Verify `positionClarity` (task2) and a Task 1-specific key (e.g.
    `keyDataSelection`) both appear correctly when `buildGradingPrompt` is
    called with `task: 'task1'` vs `task: 'task2'` — current test only
    checks task2. Add one assertion for task1 sub-criteria keys.
- Non-functional:
  - Do not change `mockAIResponse` fixture unless a new required field was
    introduced (it wasn't — `subCriteria` and `paragraphFeedback` stay
    optional per contracts).
  - Do not touch the grading error quote-alignment tests (lines 233-331) —
    unrelated to this change.

## Related Code Files

- Modify: `apps/api/src/grading/grading.service.spec.ts`
- Read only: `packages/contracts/src/grading-contracts.ts`,
  `apps/api/src/grading/grading-prompt-builder.ts` (post Phase 1)

## Implementation Steps

1. Re-run the existing suite first to establish the Phase-1 baseline:
   `pnpm exec tsx --test src/grading/grading.service.spec.ts` from
   `apps/api/`.
2. If the two existing `doesNotMatch` assertions already pass with Phase 1's
   wording, leave them as-is.
3. Add an assertion to the `should request enriched grading fields...` test
   checking for the quote-requirement rule text added in Phase 1 (match the
   exact phrase used, e.g. `/quoted phrase copied verbatim from the essay/`).
4. Add a new test (or extend the paragraph-level feedback test) that calls
   `buildGradingPrompt('task1', ...)` and asserts a Task-1-specific
   sub-criteria key (e.g. `keyDataSelection`) appears in the system prompt,
   confirming the task-branching logic from Phase 1 works for both tasks.
5. Run `pnpm exec tsx --test src/grading/grading.service.spec.ts` and
   `pnpm exec tsx --test src/grading/grading-result-persistence.spec.ts`
   again to confirm everything is green.
6. Run the broader API check (`pnpm --filter @writebuddy/api test` or the
   project's configured test script) to confirm no cross-file regressions.

## Success Criteria

- [x] All existing assertions in `grading.service.spec.ts` still pass.
- [x] New assertion confirms the essay-quote requirement text is present in
      the system prompt.
- [x] New assertion confirms task1-specific sub-criteria keys appear when
      `buildGradingPrompt('task1', ...)` is called.
- [x] `pnpm --filter @writebuddy/api test` (or equivalent) passes with 0
      failures.

## Implementation Log

- Completed 2026-07-01.
- Updated `grading.service.spec.ts` to assert `at least 2`, quote-required
  feedback, task1/task2 sub-criteria branching, and schema-safe paragraph
  label instructions.
- Added `grading-evals/call-grading-model.test.ts` after review found evals
  use the same enriched prompt and needed the same 8000-token completion cap.
- Verification: `pnpm exec tsx --test src/grading/grading.service.spec.ts`
  passed 21 tests; `pnpm --filter @writebuddy/api test:grading` passed 27
  tests; `pnpm --filter @writebuddy/api test:grading-evals` passed 16 tests.

## Risk Assessment

- **Risk:** Regex assertions are brittle against exact prompt wording chosen
  in Phase 1.
  **Mitigation:** Write assertions against the semantic content agreed in
  Phase 1's Implementation Steps (quote requirement, task-appropriate key
  names) rather than full sentence matches, so minor wording changes don't
  break tests.
- **Risk:** None expected for schema/frontend — those already ship in
  commit `ebf059f` and are untouched by this plan.
