---
date: 2026-06-28
topic: full-test-mode
---

# Full Test Mode

## Context

Executed `plans/260628-1515-full-test-mode/plan.md` to add a realistic IELTS Writing mock test flow: Task 1 and Task 2 in one 60-minute session.

## What Happened

- Added the `/questions?tab=full-test` entry path with manual and random Task 1/Task 2 selection.
- Added fullscreen `/full-test` and `/full-test/results` routes with persisted selected questions, persisted start time, countdown, dual results, average band, and partial Task 2 retry.
- Moved Full Test grading behind `POST /grading/full-test` so the backend reserves 2 credits atomically before grading both essays.
- Added quota-cost metadata support to free and premium quota guards.
- Hardened quota release with reservation metadata, exact date release, duplicate-key race handling, and zero-clamped release.
- Coalesced tracking recomputes so back-to-back Full Test grading events do not drop Task 2 progress.
- Sanitized auth return URLs and used router `href` navigation so submit retry query params survive sign-in.

## Decisions

- Full Test costs 2 credits even if Task 2 grading fails after Task 1 succeeds; the API returns a partial result and the UI offers a Task 2 retry.
- Empty Full Test essays can submit as empty content, while normal single-essay UI still blocks empty submissions.
- Questions and timer seed persist in browser storage; essay drafts remain component-local for this version.

## Validation

- `pnpm --filter @writebuddy/contracts build`
- `pnpm --filter @writebuddy/api typecheck`
- `pnpm --filter @writebuddy/web typecheck`
- `pnpm --filter @writebuddy/api exec node --import tsx --test src/quota/quota.service.test.ts src/tracking/tracking-stats.service.test.ts` -> 4/4 pass
- `pnpm run check`
- `pnpm --filter @writebuddy/api test:writing-questions-importer` -> exits 0 but runs 0 tests

## Next

- Fix importer test script so API tests are actually discovered after build.
- Decide whether submissions history should hide or label essays that have no grading result after provider failure.
- Decide whether a failed Full Test Task 2 retry should be quota-free; current behavior follows the plan's no-rollback policy and retries through normal grading.

## Unresolved Questions

- Should failed Full Test Task 2 retry consume an extra normal grading credit or be exempt?
