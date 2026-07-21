---
title: "Phase 4: Full Test combined export"
status: todo
---

# Phase 4: Full Test combined export

## Overview

Add one combined Full Test Export PDF CTA on full-test results page (not per-tab only).

## Requirements

- [ ] CTA on `FullTestResults` header actions area
- [ ] Builds combined document with Overall + Task1 + Task2
- [ ] Disabled/hidden when zero exportable graded content
- [ ] Partial (one task missing / no-response) still exports remaining content
- [ ] Unit coverage already in phase 1 for merge; this phase wires UI

## Related Code Files

- Modify: `apps/web/src/app/components/full-test-results.tsx`
- Reuse: export button or dedicated full-test wrapper calling `buildFullTestGradingPdfDocument`
- Reuse: `fullTestOverallBand`, essay contents from store

## Implementation Steps

1. Compute `hasExportableContent` from task1/task2 graded results (not pure no-response-only empty).
2. Mount export control with full-test builder inputs from store.
3. Verify overall band uses same helper as summary UI.
4. Run web tests + typecheck.

## Todo

- [ ] Full Test CTA wiring
- [ ] Partial full-test behavior check
- [ ] Final verification suite

## Success Criteria

- [ ] One combined PDF for Full Test
- [ ] Overall band Task2-weighted
- [ ] All plan acceptance criteria satisfied

## Risk Assessment

Store essays may be null after refresh — export essay section empty string OK; do not crash.
