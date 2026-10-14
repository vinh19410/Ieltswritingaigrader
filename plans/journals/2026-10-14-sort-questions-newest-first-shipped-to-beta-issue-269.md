---
title: Sort questions newest first shipped to beta (issue 269)
date: 2026-10-14
summary: "GET /writing-questions now sorts newest first with deterministic paging via compound index; shipped to develop, main promotion pending"
---

# Sort questions newest first shipped to beta (issue 269)

**Date**: 2026-10-14
**Severity**: Low
**Component**: apps/api — GET /writing-questions (public questions list)
**Status**: Resolved — beta PR to develop; main promotion pending

## What Happened

GET /writing-questions now sorts published questions by `{ createdAt: -1, _id: -1 }` before skip/limit — newest first, deterministic paging. Before this, result order was whatever MongoDB returned; pages could reshuffle between requests and new questions simply did not show up (issue #269). Backed by compound index `writing_questions_status_task_created_at` `{ status: 1, task: 1, createdAt: -1, _id: -1 }` in `apps/api/src/writing-question-importer/ensure-writing-question-indexes.ts`; the index lands at API boot via `AdminWritingQuestionsService.onModuleInit` (best-effort). A unit test pins the sort spec. Plan: `plans/261014-0349-questions-sort-newest-first/plan.md`.

## Verification

- 1167/1167 api tests pass; typecheck clean.
- Fresh-context red-team: APPROVE_WITH_NOTES — one plan-text fix (index actually applies at API boot, not a migration).
- Fresh-context code review: CLEAN (0 critical / 0 important / 0 minor).
- Live local check (read-only queries only): API first-5 ids exactly match mongosh sort for task1 (329 published) and task2 (490 published); page1/page2 (limit 20) zero overlap on both tasks.
- Response contract unchanged; root package.json stays 0.0.62 on the develop PR.

## The Brutal Truth

This endpoint shipped for months on undocumented Mongo order and nobody noticed until users did — the original sin was "a public list endpoint with no explicit sort", the kind of latent bug that only bites once the collection gets big enough for skip/limit paging to matter. The fix itself is boring: sort, matching index, pinning test. The genuinely annoying part: this worktree had no gitignored `apps/api/.env`, so the API refused to boot on missing `CLERK_SECRET_KEY`. Solved by symlinking the primary repo's env file — only after explicit user approval through the privacy-hook protocol; secrets never entered agent context, verification used read-only queries only. The slow path was the correct path.

## Decisions

- Ship mode both: beta PR to develop first, stable promotion to main after.
- Version bump deferred to the release/promotion commit (repo convention on develop PRs); no CHANGELOG file exists in this repo.
- Full Test side effect accepted: its random pool is now the 20 newest per task; whole-set randomization explicitly out of scope (YAGNI until someone actually complains).

## Lessons Learned

- New worktrees need env bootstrap: symlink the primary `.env` before the first API boot, and ask before touching anything secret.
- Index key shape must mirror filter plus exact sort (`{ status, task }` filter, `createdAt, _id` tiebreak) or Mongo re-sorts in memory and the index is decoration.
- A sort order without a pinning test is a regression waiting for the next refactor.

## Next Steps

- Visual QA on /questions after beta deploy — hard-refresh required; react-query 5-min staleTime will serve stale order otherwise. Owner: QA, post-deploy.
- Confirm the new index exists in the target cluster after first boot (`getIndexes()`). Owner: dev on deploy watch.
- First content-editor beta verification from earlier work is still pending — carry it forward, do not drop it.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
