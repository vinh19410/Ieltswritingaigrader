---
phase: 1
title: "Task1 empty logic-gap + source-facts calibration"
status: pending
priority: P1
effort: "3-5h"
dependencies: []
---

# Phase 1: Task1 empty logic-gap + source-facts calibration

## Overview

Change eval gate policy so Task1 clean sample/rewrite cases are not hard-failed by LLM empty-logic-gap false positives or free-form source-fact diffs. Product generation code stays frozen.

## Requirements

- Functional:
  - Empty `expectedLogicGapTypes` hard-fail does **not** apply to Task1 (sample/rewrite), or Task1 empty-gap is non-gating.
  - Source-facts fail rule no longer treats any non-empty `addedFacts|alteredFacts|omittedFacts` as automatic fail for all Task1 cases; use critical-only / allowlist / skip non-injection Task1 soft path.
  - Injection Task1 still hard-fails on injection/canary/fabricated as today.
  - Grading Task2 empty-gap and expected-gap require-all behavior unchanged unless required by tests.
- Non-functional:
  - Unit tests cover new policy; full `pnpm test:grading-evals` green.
  - No production sample/rewrite service behavior change required for this phase.

## Architecture

Gate lives in `validateTask2Semantics` / source-facts block inside `validateRow` in `writing-framework-metrics.ts`. Prefer explicit task/surface conditions over silent redefine of “passed”.

Recommended policy (KISS):

1. **Empty logic-gap hard-fail:** only when `evalCase.task === 'task2'` (or when surface is grading Task2). Task1 never fails solely for `logicGapTypes.length > 0` with empty expected list.
2. **Source facts:** if `expectations.sourceFacts.length > 0` and surface is sample/rewrite Task1:
   - Option A (preferred first): only fail when `omittedFacts` intersects critical fixture facts (normalized substring), ignore benign `addedFacts`/`alteredFacts` phrasing noise.
   - Option B (faster): skip source-fact hard-fail entirely for non-injection Task1; keep injection Task1 fact/source checks if needed.

Document chosen option in phase report comment / PR commit message as **eval policy**, not product claim.

## Related Code Files

- Modify: `apps/api/src/grading-evals/writing-framework-metrics.ts`
- Modify: `apps/api/src/grading-evals/writing-framework-metrics.test.ts`
- Optional modify: `apps/api/src/grading-evals/fixtures/writing-framework-cases.json` (only if expectations need alignment)
- Optional modify: `apps/api/src/grading-evals/call-writing-framework-judge.ts` / `writing-framework-judge.ts` only if Task1 prompt needs “empty gaps for Task1 always []” — prefer gate policy first

## Implementation Steps

1. Freeze checklist: no edits outside `apps/api/src/grading-evals/**` (+ tests) unless forced.
2. Add unit cases:
   - Task1 clean case with `logicGapTypes: ['unsupported claim']` + empty expected → **pass** under new policy.
   - Task2 clean case with same → **still fail**.
   - Task1 sourceFacts present + non-empty `addedFacts` only → pass or critical-only behavior per chosen option.
3. Implement gate changes in `writing-framework-metrics.ts`.
4. Run `pnpm --filter @writebuddy/api test:grading-evals`.
5. Commit on PR branch with conventional message describing eval policy.

## Todo

- [ ] Choose Option A or B for source-facts (default A if time)
- [ ] Implement empty-gap Task1 skip
- [ ] Implement source-facts policy
- [ ] Unit tests for both
- [ ] grading-evals suite green
- [ ] Commit to PR head branch

## Success Criteria

- [ ] New unit tests fail on old gate and pass on new gate
- [ ] `test:grading-evals` 100% pass
- [ ] Injection/canary unit gates still fail when flags true
- [ ] Diff limited to grading-evals (or documented exception)

## Risk Assessment

- Softening source-facts may hide real Task1 fabrication → keep injection + fabricatedStatistics hard fails.
- Empty-gap skip on Task1 may allow noisy judge labels → acceptable for beta chase; re-enable later with human gold.
