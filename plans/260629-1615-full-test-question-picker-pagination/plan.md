---
title: "Full Test Question Picker - Add Pagination"
description: "QuestionPicker in full-test setup only shows 12 questions with no way to browse more. Add offset state + PaginationControls."
status: pending
priority: P2
branch: "develop"
tags: ["full-test", "pagination", "question-picker"]
blockedBy: []
blocks: []
created: "2026-06-29T09:16:43.445Z"
createdBy: "ck:plan"
source: skill
---

# Full Test Question Picker - Add Pagination

## Overview

When users pick custom questions for a full test (manual mode → pick-task1 / pick-task2 steps), `QuestionPicker` only fetches `limit: 12` with no pagination UI. Users cannot browse beyond the first page.

The fix is minimal: add `offset` state to `QuestionPicker`, pass it to the query, and render `PaginationControls` (already exists in `question-selection.tsx` — just needs to be exported).

## Root Cause

`apps/web/src/app/components/full-test-setup-parts.tsx:76`
```ts
const questionsQuery = useQuery(writingQuestionsQueryOptions({ task, limit: 12 }));
```
No `offset` param, no pagination UI. The API already supports `offset`.

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Implement](./phase-01-implement.md) | Pending |
| 2 | [Test](./phase-02-test.md) | Pending |

## Acceptance Criteria

- Picking task1 or task2 in the full test manual flow shows pagination controls when `total > 12`
- Navigating pages updates the question list (prev/next, page X of Y label)
- Selecting a question on any page works correctly
- No regression in task1/task2 standalone question tabs
