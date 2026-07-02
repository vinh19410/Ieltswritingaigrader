---
phase: 1
title: "Audit Timer Surface"
status: completed
priority: P2
effort: "45m"
dependencies: []
---

# Phase 1: Audit Timer Surface

## Context Links

- Submit editor: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/EssaySubmission.tsx`
- Current count-up timer: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/essay-submission/writing-timer.tsx`
- Grading contract: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/packages/contracts/src/grading-contracts.ts`

## Overview

Confirm current timer behavior, submit guards, and files to change before coding.

## Key Insights

- `WritingTimer` is count-up only and has pause/reset controls.
- `EssaySubmission` disables manual submit below 50 words, but the contract allows `content: ""`.
- Full Test is out of scope and must stay on the current shared 60-minute timer.

## Requirements

- Functional: map task type to duration: Task 1 = 1200s, Task 2 = 2400s.
- Functional: define whether time-up submit bypasses word-count guard.
- Non-functional: no route, API, quota, or contract change.
- Non-functional: preserve existing sample-answer and revision behavior.

## Architecture

Timer behavior remains component-local. `EssaySubmission` owns section state and can build the submit payload. `WritingTimer` should become a controlled countdown display with `taskType`, `onTimeUp`, and reset behavior derived from selected question/task changes.

## Related Code Files

- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/essay-submission/writing-timer.tsx`
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/EssaySubmission.tsx`
- Read: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/packages/contracts/src/grading-contracts.ts`

## Implementation Steps

1. Verify all places rendering `EssaySubmission` and whether `hideWritingTimer` is set.
2. Verify submit payload construction can be reused for forced time-up submit.
3. Decide exact timer reset trigger: selected question id change, task type change, or revision reload.
4. Confirm current i18n namespace for submit labels.
5. Note manual QA paths for regular question, custom question, and revision.

## Todo List

- [x] Inventory every timer render path.
- [x] Confirm forced submit can use current `onSubmit` payload shape.
- [x] Confirm no backend validation blocks short/empty content.
- [x] Record final file list before implementation.

## Success Criteria

- [x] Implementer knows exact components to edit.
- [x] No accidental scope expansion into routes/API.
- [x] Full Test is explicitly excluded from code changes.

## Risk Assessment

- Risk: repeated time-up modal loop. Mitigation: one-shot `didExpire` or `expiredAcknowledged` state.
- Risk: timer resets while typing. Mitigation: reset only on selected question/task identity change.
- Risk: forced submit blocked by current `handleSubmit` checks. Mitigation: add explicit forced-submit path.

## Security Considerations

No new sensitive data. Do not persist essay drafts to localStorage as part of this feature.

## Next Steps

Proceed to Phase 2 after timer surfaces are confirmed.

## Validation Log

### Session 2 — 2026-06-30
- Status synced to completed after implementation and review.
- No scope drift into Full Test, routes, API, or quota logic.
