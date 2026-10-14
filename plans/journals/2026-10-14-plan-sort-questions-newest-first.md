---
title: Plan sort /questions newest-first
date: 2026-10-14
summary: "Planned createdAt-desc sort for public question list; issue #269"
---

# Plan sort /questions newest-first

## What happened
Plan for sorting the Task 1/2 lists on `/questions` by creation date, newest first: `plans/261014-0349-questions-sort-newest-first/` (GitHub issue vinh19410/Ieltswritingaigrader#269).

Root cause: `WritingQuestionsService.findQuestions` (`apps/api/src/writing-questions/writing-questions.service.ts`) runs `find().skip().limit()` with no `sort`, so Mongo returns natural order. The web paginates on the server (`question-selection.tsx`, `offset` + `PAGE_SIZE`), so a client-side sort would only reorder one page.

## Decision
- Sort in the API with `{ createdAt: -1, _id: -1 }`. The `_id` tiebreaker matters because importer batches stamp one shared `now` as `createdAt`.
- Add compound index `{ status: 1, task: 1, createdAt: -1, _id: -1 }` in `ensureWritingQuestionIndexes`. This avoids a blocking in-memory sort over docs that carry cached learning content.
- No contract change, no UI toggle, admin list untouched.

## Next steps
- Confirm the Full Test side effect: the random pool (`limit: 20` per task) becomes the 20 newest questions.
- Implement with `/ak:cook plans/261014-0349-questions-sort-newest-first/plan.md`.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
