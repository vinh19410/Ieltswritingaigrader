---
phase: 1
title: "Show read-only task/type labels in submit toolbar"
status: completed
priority: P2
dependencies: []
---

# Phase 1: Show read-only task/type labels in submit toolbar

## Overview

When `selectedQuestion.id === 'custom'` the toolbar in `EssaySubmission` currently shows nothing
about task/type because the selects are gated behind `!hasPreselectedQuestion`. Add read-only
badge labels so the user sees what they configured without being able to change them in-place.

## Related Code Files

- Modify: `apps/web/src/app/components/EssaySubmission.tsx`

## Architecture

`EssaySubmission` already has:
- `isCustomQuestion = !selectedQuestion || selectedQuestion.id === 'custom'` (line 113)
- `hasPreselectedQuestion = selectedQuestion !== null` (line 111)
- `taskType` and `essayType` state seeded from `selectedQuestion.task/.type` via the `useEffect`
  on `selectedQuestion?.id`

When both `isCustomQuestion && hasPreselectedQuestion` are true, the correct values are already
in `taskType` / `essayType`. We just need to render them as non-interactive labels.

## Implementation Steps

1. In `EssaySubmission.tsx`, locate the toolbar block (lines ~241-268):
   ```tsx
   {!hasPreselectedQuestion && (
     <div className="flex items-center gap-2">
       <Select ...>  {/* task select */}
       ...
   ```

2. Add an `else if` branch immediately after: when `isCustomQuestion && hasPreselectedQuestion`,
   render read-only chip labels instead of selects:
   ```tsx
   {!hasPreselectedQuestion && (
     /* existing selects */
   )}
   {isCustomQuestion && hasPreselectedQuestion && (
     <div className="flex items-center gap-2">
       <span className="inline-flex items-center rounded-md border bg-muted px-3 py-1.5 text-xs font-medium text-muted-foreground">
         {taskType === 'task1' ? 'Task 1' : 'Task 2'}
       </span>
       <span className="inline-flex items-center rounded-md border bg-muted px-3 py-1.5 text-xs font-medium capitalize text-muted-foreground">
         {essayType}
       </span>
     </div>
   )}
   ```

3. No other logic changes needed — `handleTaskTypeChange` already guards on `hasPreselectedQuestion`
   so no accidental mutation path exists.

## Success Criteria

- [x] On `/submit/custom`, toolbar shows "Task 1" or "Task 2" badge and essay type badge
- [x] Badges are not clickable / not wrapped in any interactive control
- [x] On `/submit/<questionId>` (non-custom), toolbar unchanged
- [x] On old free-form submit (no preselected question), selects still render as before
- [x] `pnpm run typecheck` passes
