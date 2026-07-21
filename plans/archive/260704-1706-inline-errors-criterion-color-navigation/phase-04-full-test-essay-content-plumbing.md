---
phase: 4
title: "Full Test Essay Content Plumbing"
status: completed
priority: P1
dependencies: [1, 2, 3]
effort: "3h"
---

# Phase 4: Full Test Essay Content Plumbing

## Overview

Make Full Test results pass essay content into `GradingResults` so the criterion navigator and annotated essay render for Task 1 and Task 2. This phase is deliberately narrow: persist/display only essay text needed for result rendering, not raw files or durable history.

<!-- Updated: Validation Session 1 - store Full Test essay text only after grading, not while drafting -->

## Requirements

- Functional: Full Test Task 1 result passes Task 1 essay content to `GradingResults`.
- Functional: Full Test Task 2 result passes Task 2 essay content to `GradingResults`.
- Functional: partial Task 2 failure still preserves Task 1 result plus Task 1 essay content.
- Functional: browser reload of `/full-test/results` can restore result panels with essay content from the existing Full Test session storage.
- Functional: Task 2 retry path stays unchanged.
- Non-functional: do not store raw upload blobs; Full Test uses typed text only.
- Non-functional: do not introduce durable history semantics.
- Non-functional: do not persist in-progress Full Test drafts; store essay text only after a grading result exists.

## Architecture

Current issue:

```text
FullTestSession -> POST /grading/full-test -> setFullTestResult(task, result)
  -> toDisplayGradingResult strips essay
  -> FullTestResults calls <GradingResults result={result} />
  -> no essayContent => inline annotations hidden
```

Target:

```text
setFullTestResult(task, result)
  -> store displayResult
  -> store result.essay.content as taskNEssayContent
  -> persist result-time essay content in FULL_TEST_SESSION_STORAGE_KEY

FullTestResults
  -> <GradingResults
       result={task1Result}
       essayContent={task1EssayContent}
       question={task1Question}
     />
```

## Related Code Files

- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/app-flow-store.ts`
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/full-test-results.tsx`
- Read: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/full-test-session.tsx`
- Read: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/use-grading-submission.ts`
- Modify or create tests if a lightweight store test exists; otherwise cover via typecheck and helper-level verification.

## Implementation Steps

1. Tests Before:
   - If there is an existing Zustand/store test harness, add a test that `setFullTestResult("task1", response)` stores both `task1Result` and `task1EssayContent`.
   - If no harness exists, write a small pure helper first if extraction can be factored without overengineering; otherwise document typecheck as the practical gate.
2. Extend Full Test persisted session shape:
   - Add `task1EssayContent?: string | null`.
   - Add `task2EssayContent?: string | null`.
   - Update read/write helpers to tolerate old persisted sessions without these fields.
   - Do not add draft essay fields for in-progress Full Test text.
3. Extend `AppFlowState`:
   - Add `task1EssayContent` and `task2EssayContent`.
   - Reset them in `setFullTestQuestions` and `resetFullTest`.
   - Populate from `result.essay.content` inside `setFullTestResult`.
   - For Task 2 retry, rely on the retried grading response's `essay.content` when `setFullTestResult("task2", result)` runs.
   - Preserve existing partial Task 2 error behavior.
4. Update `persistFullTestSnapshot()` to write both essay content fields.
5. Update `FullTestResults`:
   - Read question + essay content for both tasks from the store.
   - Pass `essayContent` and `question` into `ResultPanel`.
   - Keep 2xl two-column layout and mobile tabs unchanged.
6. Preserve retry:
   - `handleRetryTask2` should continue using `task2Question`.
   - Do not clear Task 1 essay content when Task 2 fails.
7. Tests After:
   - Run web helper/store tests if added.
   - Run web typecheck.
8. Regression Gate:
   - `pnpm --filter @writebuddy/web typecheck`
   - Optional manual UI smoke after implementation: submit Full Test with mock/auth state and confirm both task result panels show annotated essay + criterion navigator when matched errors exist.

## Success Criteria

- [ ] Full Test result panels no longer hide inline annotations solely because `essayContent` is missing.
- [ ] Reloaded Full Test results preserve essay content for any completed task result.
- [ ] Partial Task 2 failure preserves Task 1 result and Task 1 essay content.
- [ ] No raw file/blob state is stored.
- [ ] No in-progress Full Test draft essay text is persisted.
- [ ] Existing Full Test retry and reset flows still typecheck.

## Risk Assessment

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Storing essay text in localStorage increases sensitivity | User essay content is browser-persisted for demo flow | Store only Full Test typed essay text after grading, never uploaded files or in-progress drafts; document current demo-state caveat. |
| Old localStorage shape crashes parse | Users lose Full Test result page | Reader treats missing essay content as `null`; no crash. |
| ResultPanel props complicate two-column/tabs layout | UI regression | Keep `ResultPanel` thin and pass through props only. |
