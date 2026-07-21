---
title: "Phase 1: Pure model + visibility (TDD)"
status: todo
---

# Phase 1: Pure model + visibility (TDD)

## Overview

Build pure, unit-tested export document model and owner visibility gate. No UI, no jspdf yet.

## Requirements

- [ ] `shouldShowExportPdfAction` hides for `readOnly`, unsigned-in, and empty content
- [ ] `buildSingleGradingPdfDocument` maps result + essay + question into ordered sections
- [ ] `buildFullTestGradingPdfDocument` merges Overall via `fullTestOverallBand` + both tasks
- [ ] Optional fields omitted cleanly; top errors capped
- [ ] Strengths/weaknesses/suggestions normalize string | object contract shapes

## Related Code Files

- Create: `apps/web/src/app/components/grading-result-pdf-export-visibility.ts`
- Create: `apps/web/src/app/components/grading-result-pdf-export-model.ts`
- Create: `apps/web/src/app/components/grading-result-pdf-export-model.test.ts`
- Create: `apps/web/test/grading-result-pdf-export-visibility.test.ts`
- Reuse: `apps/web/src/app/components/full-test-overall-band.ts`, `full-test-result-display.ts`
- Types: `GradingResult`, `QuestionSummary`, `FullTestDisplayResult` from app-flow-store / contracts

## Implementation Steps (TDD)

1. Write visibility tests (share-style matrix + hasExportableContent).
2. Implement visibility helper until green.
3. Write single-builder tests with minimal `GradingResult` fixture (4 criteria, errors, optional strengths/rewrite).
4. Implement model types + single builder.
5. Write full-test builder tests (both tasks, one missing, no-response).
6. Implement full-test builder using existing overall band helper.

## Todo

- [ ] Visibility module + tests
- [ ] Single PDF document builder + tests
- [ ] Full Test document builder + tests
- [ ] `pnpm --filter @writebuddy/web test` green for new files

## Success Criteria

- [ ] All pure unit tests pass without DOM/pdf libs
- [ ] Full Test overall matches `fullTestOverallBand(task1, task2)` when both graded
- [ ] Partial full-test still produces a document when ≥1 graded task exists

## Risk Assessment

Low — pure functions only. Watch criteria field shape unions (`strengthItem` objects vs strings).
