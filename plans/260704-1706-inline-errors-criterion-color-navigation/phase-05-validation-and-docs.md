---
phase: 5
title: "Validation And Docs"
status: completed
priority: P2
dependencies: [1, 2, 3, 4]
effort: "2h"
---

# Phase 5: Validation And Docs

## Overview

Run focused regression gates across contracts, API, web UI, and Full Test state, then update project docs only where user-visible behavior or architecture changed. This phase proves the TDD phases integrated cleanly.

<!-- Updated: Validation Session 1 - docs impact should mention result-time Full Test localStorage essay content only if shipped -->

## Requirements

- Functional: all focused tests from phases 1-4 pass.
- Functional: workspace typecheck passes.
- Functional: visual/manual smoke confirms normal results, saved submission detail, and Full Test results show criterion-aware inline navigation when essay content and matched errors exist.
- Non-functional: docs update only where behavior/architecture changed.
- Non-functional: no failing test hidden or weakened.

## Architecture

Validation layers:

```text
Contract tests
  -> API prompt/schema/persistence tests
  -> Web helper/UI type safety tests
  -> Full Test result state verification
  -> Workspace typecheck
  -> Browser/manual smoke where practical
  -> Docs impact update
```

## Related Code Files

- Read/possibly update: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/docs/codebase-summary.md`
- Read/possibly update: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/docs/system-architecture.md`
- Read/possibly update: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/docs/project-changelog.md`
- Verify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/plans/260704-1706-inline-errors-criterion-color-navigation/plan.md`
- Verify: all phase files in this plan.

## Implementation Steps

1. Tests Before:
   - Re-run focused tests from phases 1-4 before broad checks so failures localize quickly.
2. Focused contract/API gates:
   - `pnpm --filter @writebuddy/contracts build`
   - `pnpm --filter @writebuddy/api test:grading`
   - `pnpm --filter @writebuddy/api typecheck`
3. Focused web gates:
   - `node --import tsx --test apps/web/test/grading-results-inline-error-items.test.ts`
   - Any store/helper test added for Full Test essay content.
   - `pnpm --filter @writebuddy/web typecheck`
4. Broad gate:
   - `pnpm run typecheck`
   - Consider `pnpm run check` if contract/API/web changes compile cleanly and time allows.
5. Browser/manual verification:
   - Start dev server only during implementation verification, not during planning.
   - Verify normal result page: four criterion controls in inline error panel position; click-scroll applies criterion color.
   - Verify saved submission detail: criterion badges/colors replay from persisted result.
   - Verify Full Test results: Task 1/Task 2 panels pass essay content and show annotations.
   - Capture evidence screenshot under `plans/evidence/` only if project practice expects visual proof for UI changes.
6. Docs impact:
   - Update `docs/codebase-summary.md` and `docs/system-architecture.md` if the Full Test state shape and criterion-aware inline errors are now real behavior.
   - Mention that Full Test result essay text is browser-persisted only after grading if that implementation ships.
   - Add concise `docs/project-changelog.md` entry if the file is actively maintained for recent product changes.
   - Do not update marketing docs.
7. Whole-plan consistency:
   - Re-read `plan.md` and all phase files.
   - Remove stale rejected options or contradictions.
   - Confirm no open questions remain.
8. Final handoff:
   - Recommend `/ck:cook ... --tdd` only if all plan files remain consistent.

## Success Criteria

- [ ] Focused contract/API/web tests pass.
- [ ] `pnpm run typecheck` passes.
- [ ] Manual or automated UI smoke covers normal results, saved submission detail, and Full Test results.
- [ ] Docs impact is either updated or explicitly recorded as none.
- [ ] Whole-plan consistency sweep reports zero unresolved contradictions.

## Risk Assessment

| Risk | Impact | Mitigation |
| --- | --- | --- |
| No component test harness exists | UI behavior may rely on manual smoke | Use pure helper tests + typecheck, then browser smoke for interaction. |
| API test script name differs | Gate command fails for tooling reason | Use existing package scripts or direct node:test command after checking `apps/api/package.json`. |
| Docs over-update | Noise in docs | Update only architecture/codebase/changelog if behavior actually shipped. |
