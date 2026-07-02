---
phase: 3
title: "Verify UI Regression"
status: completed
priority: P1
dependencies: [2]
effort: "small"
---

# Phase 3: Verify UI Regression

## Overview

Add focused verification that unmatched inline examples do not show in the UI and matched examples keep the existing annotation behavior.

## Requirements

- Functional: Regression coverage must prove unmatched examples are hidden.
- Functional: Matched examples still show and scroll to essay annotation.
- Non-functional: Use the repo's narrowest useful checks first.
- Non-functional: Do not introduce brittle full E2E if component-level coverage is enough.

## Architecture

Selected verification stack:

1. Do not add a new component-test harness for this small display fix.
2. If filtering benefits from extraction, add a small pure helper and test it only if it can use existing lightweight TypeScript test tooling without adding a frontend test stack.
3. Always run TypeScript check for web package.

## Related Code Files

- Modify or create lightweight helper test only if useful: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/`
- Read: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/package.json`
- Read: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/package.json`

## Implementation Steps

1. Inspect available scripts in root and `apps/web/package.json`.
2. Add the narrowest useful regression:
   - Prefer a small pure helper test for matched-only filtering if extraction keeps production code simple.
   - Otherwise document focused manual/browser verification for one matched + one unmatched example and the no-`essayContent` case.
3. Do not introduce a new web component test harness for this small fix.
4. Run focused check:
   - `pnpm --filter @writebuddy/web typecheck`
   - plus the helper test command if a lightweight helper test is added.
5. Run broader root `pnpm run typecheck` if the touched component affects shared types.

## Success Criteria

- [x] Test or type-level regression proves unmatched examples are hidden.
- [x] `pnpm --filter @writebuddy/web typecheck` passes.
- [x] No UI text displays `Không tìm thấy trong bài` in grading results.
- [x] Existing API quote-alignment tests remain untouched unless they fail.

## Risk Assessment

- Risk: No web component test harness exists.
- Mitigation: Use pure helper test or document manual browser verification. Do not add a heavy testing stack for this small fix.

## Unresolved Questions

<!-- Updated: Validation Session 1 - recommended verification strategy answer applied -->

None.
