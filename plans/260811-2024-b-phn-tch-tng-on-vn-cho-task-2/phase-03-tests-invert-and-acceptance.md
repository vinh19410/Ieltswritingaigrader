---
phase: 3
title: "Tests invert and acceptance"
status: completed
priority: P1
effort: "1h"
dependencies: [2]
---

# Phase 3: Tests invert and acceptance

## Overview

Invert outdated Task 2 paragraphFeedback expectations, add strip + UI gate coverage, run focused test suites, and checklist product surfaces.

## Requirements

- Functional: automated tests encode new Task 1 vs Task 2 PF contract
- Non-functional: no weakening of logicAnalysis/sentenceCorrections Task 2 enforcement tests

## Related Code Files

- Modify: `apps/api/src/grading/grading.service.spec.ts` (task2 prompt currently expects PF ~244–258)
- Modify: `apps/api/src/grading/grading-prompt-builder.test.ts` (add/adjust T1 vs T2 PF asserts)
- Modify: `apps/api/src/grading/grading-response-validation.test.ts` (mirror existing "strips task 2-only blocks from task 1" with reverse case)
- Modify: `apps/web/test/grading-results-paragraph-feedback.test.tsx` (composition gate)
- Optional: `apps/api/src/grading/grading-result-persistence.spec.ts` only if a task2 fixture forces PF presence incorrectly for new behavior

## Implementation Steps

### A. Prompt tests

1. **Task 1 positive**
   - system includes `"paragraphFeedback"`
   - system includes at least-2 / paragraph labels guidance
2. **Task 2 negative**
   - system does **not** include PF JSON template (or does not require PF entries)
   - system includes ban language for paragraphFeedback
   - system still includes `logicAnalysis` + `sentenceCorrections` MUST language
3. Update any test that builds `buildGradingPrompt('task2', ...)` and asserts PF positively (notably `grading.service.spec.ts`).

### B. Sanitizer tests

1. Body with `paragraphFeedback` + `task: 'task2'` → result has no `paragraphFeedback`.
2. Body with `paragraphFeedback` + `task: 'task1'` → result keeps `paragraphFeedback`.
3. Task 2 without PF still enforces non-empty logicAnalysis + sentenceCorrections (existing tests stay green).

### C. UI tests

1. Keep section unit tests (render when feedback present / empty null).
2. Update composition guard:
   - `GradingResults` still imports section
   - render call is behind `question?.task !== "task2"` (or equivalent source pattern)
3. Prefer source-level assert if full mount of `GradingResults` stays heavy (existing pattern).

### D. Run focused commands

```bash
pnpm --filter @writebuddy/api exec node --import tsx --test \
  src/grading/grading-prompt-builder.test.ts \
  src/grading/grading-response-validation.test.ts \
  src/grading/grading.service.spec.ts

pnpm --filter @writebuddy/web exec node --import tsx --test \
  test/grading-results-paragraph-feedback.test.tsx
```

(Adjust package filter/script names to match repo if different; prefer narrowest useful.)

### E. Manual acceptance checklist

- [ ] Grade a Task 1 essay → section "Phân tích từng đoạn văn" can appear
- [ ] Grade a Task 2 essay → section absent; logic analysis + sentence corrections present
- [ ] Open historical Task 2 submission that may still store PF → section hidden
- [ ] Shared Task 2 link → section hidden
- [ ] Full Test results Task 2 panel → section hidden
- [ ] Confirm new Task 2 Mongo `grading_results` doc omits `paragraphFeedback` (optional local inspect)

## Success Criteria

- [ ] All inverted/new unit tests pass
- [ ] No remaining production assert that Task 2 must produce PF
- [ ] Acceptance checklist checked or explicitly deferred with reason in cook report
- [ ] Task 2 enforcement for logic/sentence still green

## Risk Assessment

| Risk | Signal | Response |
|------|--------|----------|
| Missed test still requiring T2 PF | CI fail on prompt match | Grep tests for `paragraphFeedback` + `task2` |
| Over-assert ban string brittle | Flake on copy edit | Assert structural absence of template + presence of ban keyword class |
| Web package test runner path differs | Command fails | Use package.json scripts from web/api package |

## Docs impact

- Product surface change → short note in `docs/project-changelog.md` if that file is the maintained changelog for user-visible grading UI
- `docs/codebase-summary.md` only if it still claims PF is shown for both tasks
- No architecture rewrite required
