---
title: "Raise image-watermark pipeline timeouts"
description: "Raise DOWNLOAD_TIMEOUT_MS and MAGICK_TIMEOUT_MS so large YouPass Task 1 assets stop failing the shared crawler/backfill pipeline; re-run residual 25 on dev."
status: completed
priority: P1
effort: "1h"
tags: [bug, crawler, image-pipeline, timeouts]
created: 2026-08-10
source_issue: https://github.com/vinh19410/Ieltswritingaigrader/issues/157
route: bugfix
ship_mode: official
---

# Raise image-watermark pipeline timeouts

## Overview

Dev backfill (#156) left **25/884** `writing_questions` still on YouPass `imageUrl` after 3 runs. Root cause is timeouts in `image-watermark-pipeline.ts` (shared by live crawler + batch script), not bad assets.

Evidence from #156 report:

- `MAGICK_TIMEOUT_MS = 10_000` — large JPEG (~5864×3909) needs ~8.8s alone; under concurrency 10 often times out.
- Temp bump to 60s recovered +35 docs (ops-only, not committed).
- Remaining failures often `Request aborted` → `DOWNLOAD_TIMEOUT_MS = 15_000` too short for multi-MB assets (sample PNG 6000×4000 ~17MB).

## Outcome

Large YouPass CMS assets can complete download + magick watermark removal without false timeouts; residual 25 on **dev** are reprocessed toward ≈0 remaining (or documented unrecoverable).

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | Raise download + magick timeouts permanently in pipeline module | P1 |
| 2 | Keep/adjust unit tests green | P1 |
| 3 | Re-run batch on residual 25 on **dev** only | P1 |
| 4 | Optional color-replace for light-bg charts | P3 / out of scope |

## Non-goals

- Changing watermark color-replace algorithm / light-background chart quality
- Changing R2 timeouts unless new evidence
- Production backfill (dev only for residual)
- Raising concurrency or changing retry policy

## Chosen values (advice)

| Constant | Current | New | Rationale |
|----------|--------:|----:|-----------|
| `DOWNLOAD_TIMEOUT_MS` | 15_000 | **60_000** | Issue suggests 45–60s; residual includes ~17MB PNG; prefer top of range to avoid another ops bump |
| `MAGICK_TIMEOUT_MS` | 10_000 | **60_000** | Empirical: temp 60s recovered +35 under concurrency 10 |

## Phases

| # | Phase | Status |
|---|-------|--------|
| 1 | [Raise timeouts + unit tests](./phase-01-raise-timeouts-and-tests.md) | Completed |
| 2 | [Dev residual re-run](./phase-02-dev-residual-rerun.md) | Completed |

## Success Criteria

- [x] `DOWNLOAD_TIMEOUT_MS = 60_000` and `MAGICK_TIMEOUT_MS = 60_000` in `image-watermark-pipeline.ts`
- [x] Unit tests for pipeline pass (`pnpm --filter @writebuddy/api test` scoped to pipeline)
- [x] Residual 25 re-run on **dev** → remaining ≈ 0 or documented unrecoverable with evidence
- [x] No production Mongo writes during ops re-run

## Ship

Shipped pre-PR-#175 (develop). Bundled vào v0.0.36 qua PR #175 (merge `9841aa2a`). Code verify: `image-watermark-pipeline.ts:34-35` (`DOWNLOAD_TIMEOUT_MS = 60_000`, `MAGICK_TIMEOUT_MS = 120_000` — exceeds plan target).

## Implementation route

- **Route:** bugfix via `/ak:fix --auto`
- **Branch:** `fix/issue-157-raise-image-watermark-timeouts`
- **Ship mode:** official (`--ship`, target stable/default promotion from develop per ship skill)

## Risks

| Risk | Mitigation |
|------|------------|
| Longer hang on truly dead endpoints | Existing retry still finite; fail still returns `null` |
| Ops re-run hits prod URI by mistake | Phase 2 hard-check host is dev cluster before run |
| Magick still fails non-timeout reasons | Document residual as unrecoverable; do not invent algorithm fix in this issue |

## Related

- Issue: https://github.com/vinh19410/Ieltswritingaigrader/issues/157
- Residual report: `plans/260810-1326-remove-youpass-watermark-dev-backfill/reports/backfill-report-20260810-1400.md`
- Pipeline: `apps/api/src/writing-question-crawler/image-watermark-pipeline.ts`

## Validation Log

### Verification Results
- Claims checked: 6
- Verified: 6 | Failed: 0 | Unverified: 0
- Tier: Light
- Failures: none
- Evidence:
  - `image-watermark-pipeline.ts:28-29` — `DOWNLOAD_TIMEOUT_MS = 15_000`, `MAGICK_TIMEOUT_MS = 10_000`
  - `image-watermark-pipeline.ts:161` — `AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS)`
  - `image-watermark-pipeline.ts:187` — `execFile` options `{ timeout: MAGICK_TIMEOUT_MS, ... }`
  - Tests do **not** hardcode timeout numeric values (no test adjustment required beyond optional regression assertion)
  - Residual 25 `_id`s listed in backfill report
  - Live crawler + batch share same module (`writing-question-crawler.module.ts`, `remove-youpass-watermarks-batch.ts`)

### Decisions (from issue AC + evidence; no product ambiguity)
- Download timeout: **60s** (top of suggested 45–60s range)
- Magick timeout: **60s** (matches successful temp ops run)
- R2 timeout: **unchanged** (no evidence of R2 abort on residual failures)
- Color-replace improvement: **out of scope** (optional follow-up in issue)

### Whole-Plan Consistency Sweep
- No contradictions across plan.md and phases
- Stale terms: none
- Ready for implementation

## Red Team Review

| # | Severity | Finding | Disposition | Rationale |
|---|----------|---------|-------------|-----------|
| 1 | High | Ops re-run may target production Mongo if `.env` wrong | Accept | Phase 2 requires host allowlist check before any write |
| 2 | Medium | 60s × retries × concurrency can stretch wall-clock | Reject | Batch already uses concurrency 10; residual is only 25 docs; fail-soft null already in place |
| 3 | Medium | No unit test locks the new timeout values → silent regression | Accept | Phase 1 exports or asserts timeout constants used by download/magick |
| 4 | Low | Large timeouts mask slow network permanently | Reject | Values match measured need; issue AC explicit |

### Whole-Plan Consistency Sweep
- Accepted findings applied to phase-01 (timeout regression test) and phase-02 (dev host guard)
- Zero unresolved contradictions

<!-- slug: raise-image-watermark-pipeline-timeouts -->
