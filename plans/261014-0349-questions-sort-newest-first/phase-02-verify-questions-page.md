---
phase: 2
title: "Verify on /questions"
status: done
priority: P2
effort: "30m"
dependencies: [1]
---

# Phase 2: Verify on /questions

## Goal
Confirm the real page shows newest Task 1 / Task 2 questions first and paging stays consistent.

## Files to Create / Modify
- None (verification only).

## Tasks & Steps
1. Ensure local Mongo points at the dev DB (README "Dev Database"); start `pnpm run dev` (web 9000, API 9001), reusing an existing dev server if one runs.
2. Query the API directly and confirm order against the DB:
   `curl -s 'http://localhost:9001/writing-questions?task=task1&limit=5'` and the same for `task2`; compare first ids with the newest published docs by `createdAt` (mongosh: `db.writing_questions.find({status:'published',task:'task1'},{title:1,createdAt:1}).sort({createdAt:-1,_id:-1}).limit(5)`).
3. Open `http://localhost:9000/questions`: Task 1 tab, Task 2 tab, one type filter, then page 2. Check first card = newest, page 2 has no repeats from page 1. Hard-refresh the page first (react-query caches question lists for 5 minutes), otherwise a stale cache can make the fix look inactive.
4. Optional: publish a new question via `/admin/questions` and confirm it appears at the top of its task tab.

## Verification
- API order matches mongosh order for both tasks. ✅ 2026-10-14: local API (worktree build) vs `mongosh` `sort({createdAt:-1,_id:-1})` — first 5 ids identical for task1 (total 329) and task2 (total 490).
- Paging: limit 20, offset 0 vs offset 20 — zero overlap for both tasks.
- Visual pass on `http://localhost:9000/questions` (hard-refresh, tabs, type filter) was not browser-driven locally; the web renders the API array order directly (no client-side sort, code-verified) — treat the visual pass as operator QA on the beta deploy.
