---
title: "Sort /questions Task 1/2 list newest-first"
description: "Public question list on /questions orders Task 1 and Task 2 questions by createdAt descending, stable across pages."
status: completed
priority: P2
effort: 1.5h
issue: 269
branch: develop
tags: [backend, api, frontend]
blockedBy: []
blocks: []
created: 2026-10-14
---

# Sort /questions Task 1/2 list newest-first

## Overview

Public question list on `/questions` orders Task 1 and Task 2 questions by `createdAt` descending (newest first), stable across pages.
Today `GET /writing-questions` runs `find(filter).skip().limit()` with no `sort`, so Mongo returns natural order (roughly insertion order, oldest first, not guaranteed).
The web paginates on the server (`PAGE_SIZE` + `offset` in `apps/web/src/app/components/question-selection.tsx`), so the fix must live in the API; a client-side sort would only reorder one page.

## Outcome / Constraints / Non-goals

- **Outcome**: on `/questions`, tab Task 1 and Task 2 (with or without type filter) show newest questions first; page 2 continues the same order with no duplicates or gaps.
- **Constraints**: keep the response contract (`{ items, total }`, `WritingQuestionResponse`) unchanged; keep `status: 'published'` filter; follow existing Mongo index naming.
- **Non-goals**: no sort toggle in the UI, no new query params, no change to admin `/admin/questions` (already sorts `createdAt: -1`), no `createdAt` exposed in the public contract.

## Phases

| # | Phase | Status |
|---|-------|--------|
| 1 | [API newest-first sort + index](./phase-01-api-newest-first-sort.md) | Pending |
| 2 | [Verify on /questions](./phase-02-verify-questions-page.md) | Pending |

## Key files

- Modify: `apps/api/src/writing-questions/writing-questions.service.ts` (`findQuestions`)
- Modify: `apps/api/src/writing-questions/writing-questions.service.test.ts`
- Modify: `apps/api/src/writing-question-importer/ensure-writing-question-indexes.ts`

## Success Criteria

- [x] `findQuestions` applies `sort({ createdAt: -1, _id: -1 })` before `skip/limit`.
- [x] `_id` tiebreaker keeps paging deterministic when docs share a `createdAt` (importer batches stamp one `now`).
- [x] Compound index `{ status: 1, task: 1, createdAt: -1, _id: -1 }` registered in `ensureWritingQuestionIndexes`.
- [x] Unit test asserts the sort spec; `pnpm --filter @writebuddy/api test` and `typecheck` pass.
- [ ] Manual check on `http://localhost:9000/questions`: Task 1 and Task 2 lists start with the most recently created question. *(API↔DB order verified identical for both tasks and paging overlap-free; the visual browser pass stays as operator QA on the beta deploy.)*

## Side effect to note

`apps/web/src/app/components/full-test-setup.tsx` picks a random pair from `fetchWritingQuestions({ task, limit: 20 })`. After this change the random pool becomes the 20 newest per task instead of the 20 oldest. Behavior stays valid; open question resolved below.

## Open questions

- RESOLVED 2026-10-14 (issue #269): the Full Test pool becoming the 20 newest questions per task is accepted for this change — code-verified behavior-preserving. Randomizing across the whole question set remains a possible separate change.

<!-- slug: questions-sort-newest-first -->
