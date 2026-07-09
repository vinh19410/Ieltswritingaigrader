---
title: "iPad Grading Layout & Rewrite Score Floor"
description: "Fix iPad layout of overall-band criteria + 4 criterion tabs, and enforce improved-essay bands never fall below original bands."
status: pending
priority: P2
branch: "develop"
tags: [ui, frontend, backend, grading]
blockedBy: []
blocks: []
created: "2026-07-09T06:30:43.707Z"
createdBy: "ck:plan"
source: skill
---

# iPad Grading Layout & Rewrite Score Floor

## Overview

Three grading-result fixes:

1. **iPad overall-band layout** — the 4-criterion bars beside the radial dial cramp on iPad. Re-balance the split so bars get proper width in landscape.
2. **4 criterion tabs** — force a 2×2 layout (2 rows) and cut padding so tab labels breathe and free vertical space.
3. **Improved-essay score floor** — original essay is Band 8.0 but rewrite shows 7.0. Root cause: rewrite prompt asks for "one band higher" but never passes original scores, so the model grades blind. Fix = pass original bands into the prompt AND clamp each upgraded criterion to `max(aiBand, originalBand)` in code; re-clamp stale cached results on read.

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [API rewrite score floor](./phase-01-api-rewrite-score-floor.md) | Completed |
| 2 | [iPad layout & tabs UI](./phase-02-ipad-layout-tabs-ui.md) | Completed |

## Dependencies

Builds on completed plan `260708-2033-grading-ux-device-guard-rewrite-score` (introduced `upgradedBands`, `product-device-guard`, criterion tabs). No blocking relationship — that plan is `completed`. Phases here are independent and can run in parallel (distinct files: Phase 1 = API, Phase 2 = web).

## Acceptance Criteria

- On iPad landscape, the 4 criterion bars render at readable width beside the radial dial (not squeezed into a narrow column).
- The 4 criterion tabs render as 2 rows × 2 columns on iPad with reduced padding; labels remain legible.
- For every criterion, `upgradedBands[criterion] >= original[criterion]`; `upgradedOverallBand >= result.overallBand`. An 8.0 original never yields a lower improved score.
- Stale cached rewrites with a criterion below original are re-clamped and persisted on next read.
- Focused tests pass; typecheck/build green.

## Decisions (user-confirmed)

- Score fix approach: **pass original bands into prompt + clamp in code** (`max(ai, original)` per criterion).
- Legacy cache: **re-clamp on read** and update the cached document; no migration script.

## Validation Log

### Session 1 — 2026-07-09

**Verification Results**
- Claims checked: 3 (Light tier, 2 phases, Fact Checker only)
- Verified: 3 | Failed: 0 | Unverified: 0
- Key claim VERIFIED: original bands persist as `grading.<criterion>.band` (criteriaScore objects) — `grading.service.ts:177-181` + `criteriaScoreSchema` `grading-contracts.ts:65-66`. Rewrite service can read `grading.taskResponse.band` etc. for the floor.

**Decisions confirmed**
1. Phase 2 breakpoint: use `xl:` (1280px) for dial+bars side-by-side. Accepted that small laptops (1024–1279px) also stack vertically — stacked layout is clean; avoids iPad-landscape squeeze. (Q answered: "OK, dùng xl")
2. Phase 1 high-band behavior: when original is already high (8.0–9.0), `max(ai, original)` yields improved = original (no forced increase). Improved essay still renders; equal score is acceptable. NO minimum +0.5 uplift. (Q answered: "Ổn, bằng là được")

**Propagation:** No phase edits required — both answers confirm existing phase content. Phase 1 already specifies pure `max` clamp (no forced +0.5); Phase 2 already specifies `xl:` breakpoints.

### Whole-Plan Consistency Sweep
- Re-read `plan.md`, `phase-01`, `phase-02`. No stale terms, renamed fields, or superseded decisions.
- No contradictions: clamp = pure `max` everywhere; breakpoint = `xl:` everywhere; cache = re-clamp on read everywhere.
- Result: 0 unresolved contradictions. Eligible for implementation.

### Session 2 — 2026-07-09 (implementation + code review)

**Implemented**
- Phase 1: `clampUpgradedBandsToFloor` + `extractOriginalBandsFromGrading` in `grading-rewrite-score-metadata.ts`; original bands passed into rewrite prompt; clamp in `parseGeneratedRewriteResponse`; cached-return branch in `grading-rewrite.service.ts` clamps + persists `upgradedBands`. New `grading-rewrite-score-metadata.test.ts` + 2 service floor tests.
- Phase 2: `OverallBandSection` `md:flex-row`→`xl:flex-row`; `TabsList` `md:grid-cols-4`→`xl:grid-cols-4`.

**Code review fixes (from `code-reviewer`)**
- High #1: primary display path `submissions.service.ts` → `getReplayableRewriteCache` bypassed the clamp. Fixed: `submission-rewrite-cache.ts` now clamps cached bands against original on read (both read paths honor the floor).
- High #2: `upgradedOverallBand >= result.overallBand` not guaranteed by per-criterion clamp alone. Fixed: cache reader floors overall to `max(computed, grading.overallBand)`.
- Out of scope (pre-existing uncommitted changes, NOT touched): `TierAwareQuotaGuard` on rewrite endpoint (charges quota on cache hits — flagged for user decision); `CriteriaTabsSection` controlled-tabs refactor.

**Verification:** 15 API grading tests pass; API + web typecheck green.
