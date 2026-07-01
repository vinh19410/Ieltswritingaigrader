---
date: 2026-07-01
topic: full test session redesign
---

# Full Test Session Redesign

**Date**: 2026-07-01 09:53
**Severity**: Medium
**Component**: Web Full Test session UI
**Status**: Resolved

## Context

`FullTestSession` was rewritten from an embedded structured `EssaySubmission` flow into an exam-like split layout. The prompt stays read-only on the left, the essay input is a single full-height textarea on the right, and the session still submits to `POST /grading/full-test` with the same task1/task2 payload contract.

## What Changed

- Added optional `imageUrl` display below the prompt.
- Kept timer and submitting overlay intact.
- Added live word count beside the editor.
- Switched responsive layout with `ResizablePanelGroup`: horizontal on `lg+`, vertical below `lg`.
- Replaced the old task switch with a bottom segmented `Button` toggle for Task 1 / Task 2 using `aria-pressed`.
- Kept `Submit All` as the primary action.
- Updated `fullTest.session.essayPlaceholder` in both `en` and `vi`.
- UI now sends trimmed plain essay strings instead of structured sections.

## Verification

- `pnpm run typecheck` passed.
- `pnpm run check` passed.
- No runtime regression found by debugger.
- No dedicated automated full-test interaction tests existed, so coverage here is still thin.
- Code review found the Radix tabs issue, and it was fixed by moving to the segmented button switcher.
- Re-review had no findings.
- Docs and plan sync completed.

## Decisions

- Kept the API boundary unchanged. The UI changed shape, not the grading contract.
- Kept the session editor single-field. The structured section UI was extra friction for an exam flow.
- Used a button switcher instead of tabs because there are only two task states and no tab panels to manage.

## Follow-ups

- Add dedicated interaction tests for the split-pane Full Test session.
- Watch the vertical layout under `lg` for cramped screens and long prompts.

## Unresolved Questions

None.
