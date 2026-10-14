# Red-Team Review: questions-sort-newest-first (issue #269)

Date: 2026-10-14
Scope: plans/261014-0349-questions-sort-newest-first/{plan.md, phase-01-api-newest-first-sort.md, phase-02-verify-questions-page.md}
Worktree: feat/sort-questions-newest-first (based on develop). Static reading only; no tests run.

## Verdict: APPROVE_WITH_NOTES

Findings: 0 BLOCKER, 1 MAJOR (plan-text factual error, no code impact), 2 MINOR.
Implementation steps 1, 2, 4, 5 of phase-01 and all of phase-02 are correct as written. One plan claim about index creation timing is false and needs a one-sentence correction.

---

## Verified claims (all confirmed against source)

### 1. Sort spec matches the real cursor chain
`findQuestions` currently uses **chained cursor methods**, not the option-object form:
`collection.find(filter, { projection }).skip(offset).limit(limit).toArray()` — apps/api/src/writing-questions/writing-questions.service.ts:61.
The plan's proposed `find(filter, { projection }).sort({ createdAt: -1, _id: -1 }).skip(offset).limit(limit).toArray()` is a valid Mongo driver `FindCursor` chain and matches the existing style. Confirmed.

### 2. `{ createdAt: -1, _id: -1 }` is a sufficient total order
- `_id` is unique (Mongo primary key), so the two-key sort is a total order; pagination over skip/limit is deterministic.
- Missing `createdAt` sorts last under descending order (Mongo treats missing as lowest BSON value). The plan states this correctly.
- Doc sources of `createdAt`: importer requires it (`WritingQuestionDocument.createdAt: Date`, build-writing-question-document.ts:9) and stamps it on insert only via `$setOnInsert` (writing-question-repository.ts:84-88); admin creation sets `createdAt: now` (admin-writing-questions.service.ts:246).
- The plan's tiebreaker rationale is real: importer batches share ONE `now` per `bulkWrite` (writing-question-repository.ts:63-66), so all docs in a batch share an identical `createdAt` and only `_id` separates them. Confirmed.

### 3. Index field order vs actual filter (ESSD)
Public endpoint filter (service.ts:36-46): `status: 'published'` always; `task` only when in `['task1','task2']`; `type` optional.
- Web always sends `task` (question-selection.tsx:63-71 sends `task1|task2`; full-test-setup.tsx:44-45). So the dominant query is equality(status) + equality(task) + sort({createdAt:-1,_id:-1}) — the proposed index `{ status: 1, task: 1, createdAt: -1, _id: -1 }` serves it fully non-blocking. Confirmed.
- With `type` filter added: equality prefix `{ status, task }` still precedes the sort keys, so the scan yields docs in sort order with `type` applied as a residual filter during the scan — no blocking SORT. A separate per-type index is not needed. Confirmed.
- See Finding F2 for the no-task variant.

### 4. Index naming — no collision
Existing names (ensure-writing-question-indexes.ts:7-39): `writing_questions_content_hash_unique`, `writing_questions_task_status`, `writing_questions_status_created_at`, `writing_questions_source_url`. No index with key pattern `{ status:1, task:1, createdAt:-1, _id:-1 }` exists; proposed name `writing_questions_status_task_created_at` is unique and follows convention. Confirmed.

### 5. Test stub plan matches the real driver call shape
Current stub (writing-questions.service.test.ts:46-72): `find(filter)` returns `{ skip -> limit -> toArray }`, i.e. it mirrors the chained cursor style. Plan step 4 (find -> sort -> skip -> limit -> toArray, capturing `sortValue`) is exactly what the new service chain requires. `assert.deepEqual` on the literal spec object passes under node:test strict deep equality. Confirmed.

### 6. Contract safety
- `writingQuestionResponseSchema` = `{ id, task, type, title, prompt, imageUrl?, sourceUrl?, tags }` (packages/contracts/src/writing-question-contracts.ts:6-15); list shape `{ items, total }` (:19-22). Sort adds no field; contract unchanged.
- `findQuestions` has exactly two callers: the public controller (writing-questions.controller.ts:47) and its unit test. No internal reuse; no other surface inherits the sort.
- Admin list is a separate query that already sorts `{ createdAt: -1 }` (admin-writing-questions.service.ts:181-186) — untouched, as the plan claims.

### 7. Full Test side effect is safe
full-test-setup.tsx:43-50 fetches `{ task, limit: 20 }` and `pickRandomQuestion` (full-test-setup-parts.tsx:6-10) picks uniformly from the pool, falling back to the static fallback lists when empty. Pool becoming "20 newest" preserves all invariants (needs >=1 item or fallback; quota check is independent at full-test-setup.tsx:66). The plan's side-effect note and open question accurately reflect the code.

### 8. Nothing missed elsewhere
- No second query path for the public list: `fetchWritingQuestions` web callers are only question-selection (via `writingQuestionsQueryOptions`, server-state-query-options.ts:15-22) and full-test-setup. No client-side sort anywhere.
- No web e2e specs exist; no api test asserts public-list order besides the service test (which asserts skip/limit only).
- Migration script is a third (apply-mode-only) caller of `ensureWritingQuestionIndexes` (migrate-writing-questions-dev-to-prod.ts:644) — consistent with the plan's key-file list.
- Phase-2 ports 9000/9001 match README.md:36.

---

## Findings

### F1 — MAJOR (plan text is factually wrong; no code impact): "not at API boot" is false
Plan phase-01 step 3 and plan.md note say `ensureWritingQuestionIndexes` "runs from the admin service, importer and migration script, not at API boot; the index lands on next admin/importer run."

Reality: `AdminWritingQuestionsService.onModuleInit()` calls it (admin-writing-questions.service.ts:149-161, comment even says "admin list indexes"). `AdminWritingQuestionsService` is a provider of `AdminModule` (admin.module.ts:26) and `AppModule` imports `AdminModule` (app.module.ts:69), so Nest runs `onModuleInit` during API bootstrap. The call is best-effort (try/catch logs, never crashes boot).

Impact: favorable — the index lands on the next API deploy/boot automatically, and phase-2 verification does not depend on an admin/importer run. But the plan text would mislead an operator (e.g., expecting the index only after an import).

Minimal plan-text correction (phase-01 step 3, note): replace with —
"This function runs at API boot via AdminWritingQuestionsService.onModuleInit (best-effort: failure is logged, boot continues), and from importer apply runs and the dev-to-prod migration script. The index therefore lands on next API boot; the query is correct without it."

### F2 — MINOR: proposed index does not serve the no-task query variant
The endpoint allows omitting `task` (service.ts:40-42). With filter `{ status }` only, the index prefix is `{ status: 1 }` and `task` sits between status and the sort keys, so `{ createdAt:-1, _id:-1 }` cannot be satisfied from index order -> in-memory SORT for that variant. The existing `writing_questions_status_created_at` (`{ status:1, createdAt:-1 }`) serves the no-task sort better except for the `_id` tiebreaker (residual sort on ties).

Judged practically: every current web caller passes `task` (question-selection.tsx:67, full-test-setup.tsx:44-45); collection is importer-sourced and small; MAX_LIMIT=50 (service.ts:7). No extra index warranted (YAGNI). Note only; optionally mention in the index comment that the no-task variant falls back to the older index + in-memory tie sort.

### F3 — MINOR: phase-2 verification can hit a 5-minute client cache
`writingQuestionsQueryOptions` sets `staleTime: 5 * 60 * 1000` (server-state-query-options.ts:20). After deploying the API change, an already-open /questions tab can keep showing the old order from react-query cache for up to 5 minutes, which could look like the fix "didn't work" during phase-2 step 3. Add one sentence to phase-2: hard-refresh the page (or restart the web dev server) before judging order.

---

## Cosmetic (non-finding)
Index name omits the `_id` key (`writing_questions_status_task_created_at`); consistent with existing `writing_questions_status_created_at`, which also omits nothing else. Fine as proposed.

## Unresolved questions
None beyond the plan's own recorded open question (Full Test random pool = 20 newest per task) — code-verified as behavior-preserving; product sign-off stays with the issue owner.
