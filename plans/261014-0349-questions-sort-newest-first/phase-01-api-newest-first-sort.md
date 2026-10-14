---
phase: 1
title: "API newest-first sort + index"
status: pending
priority: P2
effort: "1h"
dependencies: []
---

# Phase 1: API newest-first sort + index

## Goal
`GET /writing-questions` returns published questions ordered by `createdAt` desc with `_id` desc tiebreaker, backed by a matching index.

## Files to Create / Modify
- Modify: `apps/api/src/writing-questions/writing-questions.service.ts`
- Modify: `apps/api/src/writing-questions/writing-questions.service.test.ts`
- Modify: `apps/api/src/writing-question-importer/ensure-writing-question-indexes.ts`

## Tasks & Steps
1. In `findQuestions`, change the cursor chain to
   `collection.find(filter, { projection }).sort({ createdAt: -1, _id: -1 }).skip(offset).limit(limit).toArray()`.
   Keep `countDocuments(filter)` as is. Docs without `createdAt` sort last (Mongo treats missing as lowest), `_id` keeps them stable.
2. Add a short comment above the sort explaining: newest first for `/questions`, `_id` tiebreaker because importer batches share one `createdAt`, and pagination needs a total order.
3. In `ensureWritingQuestionIndexes`, add
   `{ status: 1, task: 1, createdAt: -1, _id: -1 }` named `writing_questions_status_task_created_at`, with a comment that it backs the public list filter + sort (avoids blocking in-memory sort over docs that carry cached learning content).
   Note: this function runs at API boot via `AdminWritingQuestionsService.onModuleInit` (best-effort: failure is logged, boot continues), and from importer apply runs and the dev-to-prod migration script. The index therefore lands on next API boot. Query is correct without it. The no-`task` query variant cannot use this index for the sort keys and falls back to `writing_questions_status_created_at` plus an in-memory tie sort; every current web caller passes `task`, so no extra index is added.
4. Update `createCollectionStub` in the service test so `find()` returns `{ sort }` -> `{ skip }` -> `{ limit }` -> `{ toArray }`, capturing `sortValue`.
5. Add assertion `assert.deepEqual(collection.sortValue, { createdAt: -1, _id: -1 })` in the existing test (or a new `it('orders the public list newest first', ...)`).

## Verification
- `pnpm --filter @writebuddy/api exec node --import tsx --test src/writing-questions/writing-questions.service.test.ts`
- `pnpm --filter @writebuddy/api test`
- `pnpm --filter @writebuddy/api typecheck`

## Risk / Rollback
- Risk: low; read-only query change. Index build on a small collection is quick and non-blocking on modern Mongo.
- Rollback: revert the commit; drop `writing_questions_status_task_created_at` if desired.
