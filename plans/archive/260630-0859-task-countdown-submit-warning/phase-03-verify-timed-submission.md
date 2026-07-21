---
phase: 3
title: "Verify Timed Submission"
status: completed
priority: P1
effort: "45m"
dependencies: [2]
---

# Phase 3: Verify Timed Submission

## Context Links

- Web package scripts: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/package.json`
- Root scripts: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/package.json`
- Submit route: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/routes/_fullscreen/submit.$questionId.tsx`

## Overview

Verify type safety and user flows for countdown, warning modal, and forced/continued submission.

## Key Insights

- There are no web unit/e2e test scripts currently.
- Web verification should rely on typecheck/build plus manual browser QA.
- Root `pnpm run check` runs build + typecheck through Turbo and is the broader safety gate.

## Requirements

- Functional: user can submit current draft from expired warning.
- Functional: user can continue writing after expired warning.
- Non-functional: no TypeScript errors.
- Non-functional: no visual overlap in desktop/mobile toolbar.

## Architecture

Validation covers component state transitions:

```text
running -> warning (<=5m) -> expired dialog -> submit-now -> grading
running -> warning (<=5m) -> expired dialog -> continue -> editable -> manual submit
```

## Related Code Files

- Read/verify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/EssaySubmission.tsx`
- Read/verify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/essay-submission/writing-timer.tsx`

## Implementation Steps

1. Run `pnpm --filter @writebuddy/web typecheck`.
2. If clean, run `pnpm run typecheck`.
3. If time allows, run `pnpm run check` for build coverage.
4. Manually verify Task 1 submit page initial countdown and layout.
5. Manually verify Task 2 submit page initial countdown and layout.
6. Manually verify expired warning actions using a temporary local-only shortened duration during development; revert before final diff.
7. Verify final diff does not include temporary test duration or debug logs.
8. Verify final diff does not include Full Test files.
9. Evaluate docs impact. Likely minor: update `docs/codebase-summary.md` only if behavior shipped.

## Todo List

- [x] Web typecheck passes.
- [x] Root typecheck passes.
- [x] Build/check gate passes or failure documented.
- [x] Submit-now path verified by code-path tester/reviewer; browser click-through skipped because submit route is auth-gated.
- [x] Continue-writing path verified by code-path tester/reviewer; browser click-through skipped because submit route is auth-gated.
- [x] Temporary timer shortcuts removed.
- [x] Full Test files unchanged.

## Success Criteria

- [x] `pnpm --filter @writebuddy/web typecheck` exits 0.
- [x] `pnpm run typecheck` exits 0.
- [x] No temporary shortened countdown remains.
- [x] No unrelated files changed.
- [x] No Full Test files changed.
- [x] Docs impact stated.

## Risk Assessment

- Risk: manual QA with long timers is slow. Mitigation: use temporary shortened duration locally only, then revert and verify diff.
- Risk: no automated UI tests. Mitigation: typecheck plus focused manual QA; future e2e can be added when test harness exists.

## Security Considerations

Confirm no essay content is written to console, storage, URL, or docs during verification.

## Next Steps

After verification, run code review before merge. Update changelog/roadmap only after implementation ships.

## Validation Log

### Session 2 — 2026-06-30
- Status synced to completed after typecheck, check, and review passes.
- Submit-now and continue-writing verified by code-path review; browser click-through omitted because route is auth-gated.
