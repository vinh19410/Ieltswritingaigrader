---
phase: 2
title: "Web under-only presentation + tests"
status: pending
priority: P1
effort: "45m"
dependencies: [1]
---

# Phase 2: Web under-only presentation + tests

## Overview

Chặn user-facing output cho legacy `status: 'over'`: banner không render, PDF model không export message. Giữ under path + i18n under keys.

## Requirements

- Functional: only `status === 'under'` shows in UI/PDF
- Functional: wordCount still displayed independently
- Non-functional: contracts type still accepts over for parse/history
- Optional: remove dead over i18n keys if no remaining refs

## Related Code Files

- Modify: `apps/web/src/app/components/grading-word-count-warning-banner.tsx` and/or `GradingResults.tsx`
- Modify: `apps/web/src/app/components/grading-result-pdf-export-model.ts`
- Modify: `apps/web/src/app/components/grading-result-pdf-export-model.test.ts`
- Optional: `apps/web/src/i18n/locales/en/common.json`, `vi/common.json`
- Do not modify: `packages/contracts/src/grading-contracts.ts` (keep over in enum)

## TDD Steps

1. **Red** — PDF export tests:
   - When fixture has `status: 'over'`, `section.wordCountWarning` must be `undefined`
   - When fixture has `status: 'under'`, message still exported
   - Existing omit-when-undefined case still holds
2. Prefer small pure helper if useful, e.g. `isUnderWordCountWarning(w)` or inline `status === 'under'`
3. **Green** — Update `buildTaskSection` / map path:
   ```ts
   wordCountWarning:
     input.result.wordCountWarning?.status === 'under'
       ? input.result.wordCountWarning.messageVi
       : undefined,
   ```
4. Banner: early-return null if `warning.status !== 'under'` OR gate at `GradingResults` before mount
   - Prefer gate at render site + simplify banner to under-only styling (remove over branch) for clarity
5. If banner only handles under, simplify props usage; keep type as WordCountWarning from contracts
6. Clean overTitle/overBody i18n if unused

## Implementation Steps

1. Update PDF model tests first, then model
2. Update GradingResults and/or banner to skip over
3. Adjust PDF fixture that currently uses status over if assertions need under cases
4. Grep for `overTitle|overBody|status === \"over\"|status: \"over\"` in web

## Success Criteria

- [ ] PDF test: over → no warning text; under → has text
- [ ] UI: over warning not mounted; under still mounts
- [ ] No contract schema change
- [ ] Web focused tests for pdf-export-model pass

## Risk Assessment

- Medium if only PDF fixed but banner forgotten — both in this phase checklist
- Shared submissions path reuses grading fields as-is; presentation filter is web-side, sufficient for user-facing
