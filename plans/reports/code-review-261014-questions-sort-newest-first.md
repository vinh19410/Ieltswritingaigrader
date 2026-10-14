# Code Review: feat/sort-questions-newest-first (issue #269)

Date: 2026-10-14
Scope: `git diff develop...HEAD` — feature commit e8d4d56 (review target), plan-docs commit 23ff86e (sanity glance).
Worktree: /Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-sort-questions-newest-first
Mode: read-only on code. Tests/typecheck NOT rerun (inputs unchanged from the pre-verified run: 1167 pass, typecheck clean).

## Verdict: CLEAN — Critical: 0, Important: 0, Minor: 0

All six attack vectors checked; each verified against source. Details below.

---

## 1. Sort placement in the cursor chain — correct

`apps/api/src/writing-questions/writing-questions.service.ts:62-70`

```ts
collection.find(filter, { projection })
  .sort({ createdAt: -1, _id: -1 })
  .skip(offset)
  .limit(limit)
  .toArray()
```

- In the MongoDB Node driver, `sort()`/`skip()`/`limit()` are cursor option setters bundled into a single find command; placing `sort` before `skip`/`limit` is the documented conventional chain and is functionally correct. Sort runs server-side before projection, so `createdAt` does not need to be in the projection (it is not — correct).
- `{ createdAt: -1, _id: -1 }` is a total order: `_id` is the unique primary key, and descending `_id` (ObjectId embeds a timestamp) approximates insertion order within a shared-`createdAt` batch. Offset pagination over a total order satisfies "page 2 continues the order, no duplicates".
- Both write paths stamp `createdAt`, so the sort key is never missing in practice: importer sets it once per `bulkWrite` via `$setOnInsert` (`writing-question-repository.ts:63, 84-88` — one `now` per batch, confirming the tiebreaker rationale); admin creation sets `createdAt: now` (`admin-writing-questions.service.ts:246`). Even a hypothetical missing `createdAt` sorts last deterministically under descending order.

## 2. Index definition — correct, no collision, comment accurate

`apps/api/src/writing-question-importer/ensure-writing-question-indexes.ts:35-40`

- Key order follows ESSD: equality prefix `{ status: 1, task: 1 }` first, sort keys `{ createdAt: -1, _id: -1 }` after with matching directions. Serves the dominant public query (status + task equality + newest-first sort) with no blocking SORT. With the optional `type` filter, the `{ status, task }` prefix still precedes the sort keys, so ordering stays index-provided and `type` is a residual scan filter — no separate per-type index needed.
- Name `writing_questions_status_task_created_at` is unique against the four existing names (`content_hash_unique`, `task_status`, `status_created_at`, `source_url`) and follows the `writing_questions_*` convention. Non-unique flag is correct (uniqueness not intended).
- Comment claims verified:
  - "every current web caller passes task" — confirmed: `apps/web/src/app/components/question-selection.tsx:64-70` always sends `task1|task2`; `apps/web/src/app/components/full-test-setup.tsx:44-45` sends both tasks.
  - No-task variant falls back to `writing_questions_status_created_at` + in-memory tie sort — accurate; documenting it in the comment is the right YAGNI call given importer-sourced small collection and MAX_LIMIT=50 (`writing-questions.service.ts:7`).
  - Index lands at API boot: `AdminWritingQuestionsService.onModuleInit` calls `ensureWritingQuestionIndexes` (`admin-writing-questions.service.ts:149-151`), best-effort try/catch. `createIndex` is idempotent, so the boot-time call is safe.

## 3. Test quality — pins the sort spec, no tautology

`apps/api/src/writing-questions/writing-questions.service.test.ts:31, 48-79`

- Stub chain order `find -> sort -> skip -> limit -> toArray` exactly matches the service call order; nested closures fail loudly if the service ever calls a method outside the chain.
- `assert.deepEqual(collection.sortValue, { createdAt: -1, _id: -1 })` under `node:assert/strict` is strict deep equality (key-order-insensitive, value-strict). The stub records what the service actually passes, so dropping the `_id` tiebreaker or flipping a direction breaks the test. As a unit-interaction test with the driver mocked, this is the right granularity; asserting chain-call ORDER would be over-testing since driver semantics make setter order irrelevant.
- Assertion lives in the existing test that also exercises `task` + `type` filters — so it pins the sort under the residual-filter path too. Follows plan step 4/5.

## 4. Regression risk — none found

- `findQuestions` callers: exactly the public controller (`writing-questions.controller.ts:47`) and its unit test. No other surface inherits the sort.
- Admin path untouched: not in the diff; admin list still sorts `{ createdAt: -1 }` (`admin-writing-questions.service.ts:183`).
- Contract unchanged: `git diff develop...HEAD -- packages/` is empty; `writingQuestionResponseSchema` (`packages/contracts/src/writing-question-contracts.ts:6-15`) and list shape `{ items, total }` untouched; sort adds no field.
- Known behavioral side effect (not a defect): Full Test random pool becomes "20 newest per task" (`full-test-setup.tsx:43-50` + `pickRandomQuestion` with static fallbacks). Invariants preserved; already recorded as the plan's open question for product sign-off.
- Web pagination: `/questions` paginates server-side with `offset`, so the deterministic order is exactly what stable paging needs.

## 5. Comment quality — good

`writing-questions.service.ts:60-61`: explains the why (newest first for /questions; `_id` tiebreaker because importer batches share one `createdAt`; total order for stable pagination). No plan IDs, phase numbers, or finding codes. Factually verified against `writing-question-repository.ts:63`.

## 6. Repo conventions — consistent

- Semicolons: `ensure-writing-question-indexes.ts` is semicolon-free — the added lines (30-40) are semicolon-free. `writing-questions.service.ts` uses semicolons — added lines match. Both files internally consistent.
- Commit messages: `feat(api): sort public writing questions newest first` and `docs(plans): correct index boot timing note...` — conventional, scoped, no AI references; `docs(plans):` matches existing develop history (e.g. fb0d639). The no-`docs`-for-`.claude` rule does not apply (changes are under `plans/`).

## Plan docs (sanity glance) — accurate

23ff86e's correction matches verified reality: `onModuleInit` at `admin-writing-questions.service.ts:149-151` (boot-time, best-effort), importer apply runs, and the dev-to-prod migration script. Phase-02 hard-refresh note matches the 5-minute `staleTime` at `apps/web/src/app/server-state-query-options.ts:20`.

## Informational (non-finding)

- Index name omits the `_id` key while the key pattern includes it (`writing_questions_status_task_created_at`). Consistent with the existing `writing_questions_status_created_at`, which also names only the "meaningful" keys. No action.

## Unresolved questions

None. The Full Test pool-shape note remains a product-level open question already tracked in the plan, not a code defect.

VERDICT: CLEAN — Critical: 0, Important: 0, Minor: 0
