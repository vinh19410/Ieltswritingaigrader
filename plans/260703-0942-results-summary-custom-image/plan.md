---
title: "Results Summary Custom Image Cleanup"
description: "Remove the revise action from normal results and make question summary preserve attached prompt images plus a capitalized essay-type tag."
status: pending
priority: P2
branch: "main"
tags:
  - frontend
  - ux
  - grading-results
  - custom-question
blockedBy: []
blocks:
  - 260628-1940-grading-results-section-grid-redesign
created: "2026-07-03T02:42:52.466Z"
createdBy: "ck:plan"
source: skill
---

# Results Summary Custom Image Cleanup

## Overview

Small fast-mode UI cleanup for `/results`: remove the bottom **Sửa lại bài viết** action, show the attached prompt image in **Tóm tắt đề bài** when the selected/custom Task 1 question has `imageUrl`, and render the essay-type badge with its first character uppercase.

No API/contract/storage changes. Keep existing transient result flow: Zustand stores display-safe result data; raw uploads stay out of browser persistence.

## Verified Context

- Results route passes `resultQuestionSummary ?? selectedQuestion` into `GradingResults`.
- `QuestionSummary` currently has `task`, `type`, `title`, `prompt`; it drops `imageUrl`.
- Custom Task 1 setup stores prompt image as `selectedQuestion.imageUrl`, but grading response has no `questionId`, so current summary fallback loses that image.
- Published Task 1 questions already can carry `imageUrl`.
- `ResultActionsSection` renders **Sửa lại bài viết** only when `onReviseEssay` is passed; `/results` is the only caller that passes it.

## Cross-Plan Dependencies

| Relationship | Plan | Status | Handling |
| --- | --- | --- | --- |
| Blocks | `260628-1940-grading-results-section-grid-redesign` | pending | Its final verification should run after this result UI delta. |
| Related | `260628-2004-custom-question-with-image-upload` | pending/stale | Code already has prompt-image flow; no blocking dependency. |
| Related | `260701-0841-custom-question-default-task-1` | pending/stale | Code already defaults custom setup to Task 1; no file ownership conflict expected. |

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Implement Result Summary UI Changes](./phase-01-implement-result-summary-ui-changes.md) | Pending |
| 2 | [Validate Result Flow](./phase-02-validate-result-flow.md) | Pending |

## Dependencies

Implementation depends on existing web stack only: React, Zustand flow store, `GradingResults`, and shadcn-style `Card`/`Badge`/`Button` primitives.

## Success Criteria

- `/results` bottom action area no longer shows **Sửa lại bài viết**.
- **Nộp bài khác** still resets flow and returns to `/questions`.
- **Tóm tắt đề bài** shows a prompt image when `question.imageUrl` exists, including custom Task 1 prompt images and published Task 1 images.
- Custom results keep the custom prompt/title/type summary even when grading response lacks `questionId`.
- Essay-type tag displays first character uppercase, e.g. `Bar chart`, `Opinion`.
- `pnpm --filter @writebuddy/web typecheck` passes.

## Docs Impact

None. User-visible tweak, but no setup, command, architecture, security, or public contract change.

## Unresolved Questions

None.
