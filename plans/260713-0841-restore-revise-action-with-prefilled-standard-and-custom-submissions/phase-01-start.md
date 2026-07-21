---
phase: 1
title: "Revision contracts and state"
status: completed
priority: P1
effort: "3h"
dependencies: []
---

# Phase 1: Revision contracts and state

## Overview

Add pure, testable route/draft helpers and a revision-safe Zustand action before wiring UI. Preserve existing normal selection/reset semantics.

## Requirements

- Functional: resolve regular/fallback vs custom revision destinations; parse `/questions` search with optional `revise`; derive clean or hydrated custom form state.
- Functional: update custom `selectedQuestion` during revision without clearing current grading/revision context.
- Non-functional: no raw `File` in Zustand, no new dependency, no Full Test changes.

## Architecture

Pure helpers own navigation/search/hydration decisions. `setSelectedQuestionForRevision` changes only question metadata; existing `setSelectedQuestion` and `resetFlow` keep their destructive fresh-flow semantics.

## Related Code Files

- Modify: `/Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-codex-feat-restore-revise-prefill/apps/web/src/app/app-flow-store.ts`
- Create: `/Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-codex-feat-restore-revise-prefill/apps/web/src/app/revision-flow.ts`
- Create: `/Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-codex-feat-restore-revise-prefill/apps/web/test/revision-flow.test.ts`
- Create: `/Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-codex-feat-restore-revise-prefill/apps/web/test/app-flow-store-revision.test.ts`

## Tests Before

1. Add failing cases for regular/fallback/custom destinations, missing selected question, and whether a fetched standard question must sync into flow state.
2. Add failing cases for custom Task 1/Task 2 hydration, stale state with `revise=false`, extracted file text, and absence of raw file state.
3. Add failing store case proving revision metadata update preserves grading/revision state while `resetFlow()` still clears it.

## Refactor

1. Implement pure search, destination, standard-question sync, and custom draft helpers in `revision-flow.ts`.
2. Add explicit `setSelectedQuestionForRevision` action; do not add flags to existing destructive actions.
3. Keep crafted revision-origin validation outside scope, but sync a fetched standard question into flow state on fresh direct submit so its normal result can offer revision.

## Tests After

1. Run focused revision helper/store tests.
2. Re-run all existing web Node tests to detect state-helper regressions.

## Implementation Steps

1. Write tests first against exported pure helpers and Zustand public actions.
2. Implement smallest helper/state surface satisfying tests.
3. Verify existing selection, reset, Full Test state, and file extraction boundaries remain unchanged.

## Todo

- [x] Add failing revision helper tests.
- [x] Add failing revision store tests.
- [x] Implement helpers and revision-safe store action.
- [x] Pass focused and existing web tests.

## Success Criteria

- [x] Helpers return exact typed TanStack destinations/search state.
- [x] Fresh direct standard submit retains its fetched question in flow state without disturbing an already-matching selection.
- [x] Fresh custom visits always return defaults despite stale revision store values.
- [x] File revision draft contains extracted text and no raw file.
- [x] Revision metadata update preserves current result; normal reset behavior unchanged.

## Regression Gate

```bash
pnpm --filter @writebuddy/api exec tsx --test "$PWD"/apps/web/test/*revision*.test.ts
pnpm --filter @writebuddy/api exec tsx --test "$PWD"/apps/web/test/*.test.ts
pnpm --filter @writebuddy/contracts build
pnpm --filter @writebuddy/web typecheck
```

## Risk Assessment

- Risk: helper shape diverges from TanStack navigation types. Mitigate through route integration typecheck.
- Risk: revision update accidentally erases comparison state. Mitigate with direct Zustand regression test.

## Security Considerations

- Keep raw uploads component-local. Only server-extracted essay text enters transient revision state.
