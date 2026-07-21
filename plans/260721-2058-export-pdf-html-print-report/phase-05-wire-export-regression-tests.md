---
phase: 5
title: "Wire export + regression tests"
status: pending
priority: P1
effort: "1h"
dependencies: [4]
---

# Phase 5: Wire export + regression tests

## Overview

Confirm export button wiring needs no API change; run full web PDF-related regression suite; fix any typecheck/lint fallout; document manual smoke checklist.

## Requirements

- Functional: `GradingResultExportButton` continues to call builders + `renderAndDownloadGradingPdf` unchanged.
- Functional: visibility + model tests still pass.
- Non-functional: typecheck clean for touched packages.
- Non-functional: no secrets in code.

## Architecture

No architecture change — integration verification phase.

## Related Code Files

- Verify: `grading-result-export-button.tsx`
- Verify: model + visibility tests
- Possibly: i18n keys only if new error strings (prefer reuse existing)

## Implementation Steps

1. Run:
   - `pnpm --filter @writebuddy/web exec node --test ...` for pdf/band tests (match package scripts)
   - or monorepo `pnpm test` scoped if available
2. Run typecheck for web.
3. Manual smoke checklist (record in phase notes if fails):
   - Single export visual
   - Full Test combined
   - VI essay characters
   - Shared page no button
4. Fix regressions only in scope.

## Todo

- [x] Model tests pass
- [x] Visibility tests pass
- [x] New band + export + print tests pass
- [x] Typecheck clean
- [x] Manual smoke note

## Success Criteria

- [x] All AC from plan.md checked or manually verified where automated N/A
- [x] No public contract break on export button props
- [x] Ready for `/ak:code-review` and beta ship

## Risk Assessment

Low if phases 1–4 green. Block ship only on failing automated tests or broken export.

## TDD

Regression suite is the gate; do not weaken existing assertions.
