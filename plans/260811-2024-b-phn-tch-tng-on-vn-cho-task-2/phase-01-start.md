---
phase: 1
title: "Scope lock and inventory"
status: completed
priority: P1
effort: "15m"
dependencies: []
---

# Phase 1: Scope lock and inventory

## Overview

Lock product decisions and confirm load-bearing file points before editing. No product code changes in this phase beyond plan notes if needed.

## Requirements

- Functional: decisions written and agreed with plan.md
- Non-functional: zero scope creep into rewrite / schema deletion / Mongo migration

## Decisions (locked)

| Decision | Choice | Why |
|----------|--------|-----|
| Approach | 3-layer: prompt + API strip + UI hide | UI-only leaves model cost + persist noise |
| Historical Mongo | Keep field; hide in UI | Avoid migration; strip-on-write for new grades only |
| Schema | Keep `paragraphFeedback` optional | Task 1 + backward compat |
| Task 2 examiner blocks | Keep `logicAnalysis` + `sentenceCorrections` | Product replacement for PF depth |
| UI gate expression | `question?.task !== 'task2'` | Fail-open for missing question; hide known Task 2 |
| Deploy | Ship layers together | Avoid half-state windows |

## Related Code Files

- Read: `apps/api/src/grading/grading-prompt-builder.ts` (PF shared block ~357–366, template ~444–451, T2 rule ~173–175, ~334, rules ~468, ~472)
- Read: `apps/api/src/grading/grading-response-validation.ts` (task-scoped strip ~86–96)
- Read: `apps/web/src/app/components/GradingResults.tsx` (~193)
- Read: `apps/web/src/app/components/grading-paragraph-feedback-section.tsx`
- Read: `packages/contracts/src/grading-contracts.ts` (`paragraphFeedback` optional)
- Read: `packages/contracts/src/grading-generated-response-enforcement.ts` (T2 logic+sentence required)

## Implementation Steps

1. Re-read the files above at cook time (line numbers may drift).
2. Confirm surfaces that pass `question` into `GradingResults`: results page, submission detail, admin detail, shared view, full-test panels.
3. Do not start code edits until inventory checked.

## Success Criteria

- [ ] Decisions table above matches product intent
- [ ] File inventory verified against current tree
- [ ] No open product questions blocking phase 2

## Risk Assessment

- Stale line numbers → always re-grep symbols (`TASK_2_PARAGRAPH_FEEDBACK_RULE`, `paragraphFeedback`, `parseValidatedGradingResponse`) before patching.
