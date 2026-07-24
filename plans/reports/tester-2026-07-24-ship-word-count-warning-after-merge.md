# QA Report — Ship after merge origin/main → develop

**Date:** 2026-07-24  
**Scope:** Word-count warning under-only (#71 / PR #74) + full monorepo suite post-merge  
**Branch:** `develop` (ahead origin/develop by 2; merge commit `2e23f0d`)  
**Role:** tester (ship pipeline)

## Diff-aware mapping

Changed (merge PR #74):
- `apps/api/src/grading/word-count-warning.ts` + `.test.ts`
- `apps/web/src/app/components/GradingResults.tsx`
- `apps/web/src/app/components/grading-result-pdf-export-model.ts` + `.test.ts`
- `apps/web/src/app/components/grading-word-count-warning-banner.tsx`
- i18n en/vi `common.json`

Mapped tests (Strategy A co-located):
- API: `word-count-warning.test.ts` → suite `buildWordCountWarning`
- Web: `grading-result-pdf-export-model.test.ts` → case `exports under word-count warnings but ignores legacy over status`

Unmapped UI (no dedicated component unit tests):
- [!] `GradingResults.tsx` / `grading-word-count-warning-banner.tsx` — covered indirectly via PDF model gate + banner type guard; no React render test for banner visibility

## Commands run

| # | Command | Result |
|---|---------|--------|
| 1 | `pnpm --filter @writebuddy/api test -- word-count-warning` | PASS — 244/244 (package script runs full API suite; filter arg not isolating) |
| 2 | `pnpm --filter @writebuddy/web test -- grading-result-pdf-export-model` | PASS — 112/112 (same: full web suite) |
| 3 | `pnpm test` (root turbo) | PASS — 4/4 tasks |
| 4 | `pnpm run typecheck` | PASS — 5/5 tasks |

## Test Results Overview

| Package | Pass | Fail | Skipped | Duration |
|---------|------|------|---------|----------|
| `@writebuddy/contracts` | 35 | 0 | 0 | ~0.9s (cache hit) |
| `@writebuddy/api` | 244 | 0 | 0 | ~2.8s |
| `@writebuddy/web` | 112 | 0 | 0 | ~3.7s |
| `@writebuddy/blog` | n/a (no test script) | — | — | — |
| **Total unit** | **391** | **0** | **0** | turbo ~5.2s |

**Failed tests:** none

## Word-count specific coverage (verified)

API `buildWordCountWarning`:
- Task1 149 → `under` (min 150)
- Task1 150 / 220 / 221 → `undefined` (no over warning)
- Task2 249 → `under` (min 250)
- Task2 250 / 340 / 341 → `undefined` (over-length ignored)

Web PDF model:
- `status: "under"` → exports `messageVi`
- legacy `status: "over"` → ignored (no PDF warning line)

Contracts:
- `wordCountWarning` shape still accepts legacy `over` in schema (compat) — gap-fields tests pass

## Coverage Metrics

Not generated (no `test:coverage` in this run). Critical path for #71 covered by unit tests above.

## Performance Metrics

- Full `pnpm test`: ~5.2s turbo wall time
- No flaky/slow outliers flagged; API eval stamp tests ~0.3s each (expected)

## Build / Typecheck Status

- `pnpm run typecheck`: **PASS** (contracts, api, web, blog)
- Blog: 0 errors; 14 hints only (deprecated `z` from `astro:content`, inline JSON-LD scripts) — pre-existing, non-blocking

## Critical Issues

None. Ship unit gate green.

## Recommendations

1. Optional: add unit test for `isUnderWordCountWarning` + banner render (legacy `over` hidden) — currently only PDF model asserts legacy ignore.
2. Node test filter (`-- word-count-warning`) does not isolate in package scripts; document or switch to `node --test --test-name-pattern` if focused CI needed.
3. e2e not run (out of ship unit scope this task).

## Next Steps

1. Ship pipeline may proceed past unit/typecheck for this merge.
2. If visual QA required: manual banner check under-min essay vs over-length essay.

## Unresolved questions

None.
