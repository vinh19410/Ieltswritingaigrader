---
phase: 1
title: "API rewrite score floor"
status: completed
effort: "M"
---

# Phase 1: API rewrite score floor

## Overview

Improved-essay score must never fall below the original essay score. Root cause: `grading-rewrite-prompt-builder.ts` asks the model to grade "one band higher" but the original bands are never passed in, so it grades blind. Fix in two layers: (1) pass original bands into the prompt as the baseline to upgrade from, (2) clamp each upgraded criterion to `max(aiBand, originalBand)` deterministically in code so a model miss can never regress. Also re-clamp stale cached results on read.

## Requirements

- Functional: for each criterion, `upgradedBands[c] >= original[c]`; recompute `upgradedOverallBand` from clamped bands; clamp applies to fresh generation AND cached reads.
- Non-functional: no new dependency; preserve existing contract shape; band values stay valid (0.5 increments, 4.0–9.0).

## Architecture

Original bands live on the `grading` document already loaded in `generateFullEssayRewrite` (`grading.taskResponse.band`, `.coherenceCohesion.band`, `.lexicalResource.band`, `.grammaticalRange.band`). Extract them into an `originalBands: UpgradedBands` shape once, then:

- Pass `originalBands` into `buildFullEssayRewritePrompt` so the prompt states the current per-criterion scores and instructs "each upgraded band must be >= the current band, target +0.5–1.0".
- Add `clampUpgradedBandsToFloor(upgraded, original)` in `grading-rewrite-score-metadata.ts` returning per-criterion `max`. Apply it in `parseGeneratedRewriteResponse` (fresh) and in the cached-return branch of the service (stale cache).
- `calculateUpgradedOverallBand` runs on the clamped bands.

Data flow:
```
grading doc → originalBands
  ├─ fresh: prompt(originalBands) → AI bands → clamp(ai, original) → overall → persist
  └─ cache: cached bands → clamp(cached, original) → if changed, persist + return
```

## Related Code Files

- Modify: `apps/api/src/grading/grading-rewrite-score-metadata.ts` — add `clampUpgradedBandsToFloor`, export `originalBands` extractor helper (`extractOriginalBandsFromGrading`).
- Modify: `apps/api/src/grading/grading-rewrite-prompt-builder.ts` — accept `originalBands`, embed baseline + floor rule in system/user prompt.
- Modify: `apps/api/src/grading/grading-generated-rewrite-response.ts` — `parseGeneratedRewriteResponse` takes `originalBands`, clamps before computing overall.
- Modify: `apps/api/src/grading/grading-rewrite.service.ts` — build `originalBands`, pass to prompt + parser; clamp cached-return branch and persist when clamp changes values.
- Modify: `apps/api/src/grading/grading-rewrite.service.test.ts` — cover floor on fresh + cached.
- Create: `apps/api/src/grading/grading-rewrite-score-metadata.test.ts` (if not present) — unit-test clamp + extractor.

## Implementation Steps

1. In `grading-rewrite-score-metadata.ts` add:
   - `clampUpgradedBandsToFloor(upgraded: UpgradedBands, floor: UpgradedBands): UpgradedBands` → per-criterion `Math.max`.
   - `extractOriginalBandsFromGrading(grading): UpgradedBands` reading `.band` off each criterion; guard non-number with fallback (skip clamp if any missing — return upgraded unchanged).
2. Update `buildFullEssayRewritePrompt(essay, originalBands)`: add current scores block and rule "Each upgraded band MUST be >= the current band for that criterion; never lower it."
3. Update `parseGeneratedRewriteResponse(aiText, originalBands)`: after validation, `const clamped = clampUpgradedBandsToFloor(upgradedBands, originalBands)`; use clamped for `upgradedBands` and `calculateUpgradedOverallBand`.
4. Update service: build `originalBands` from `grading`; pass to prompt + parser. In the cached-return branch (lines ~76–100), clamp `grading.upgradedBands` against `originalBands`; if clamp changed values, add to `cacheUpdates` and recompute overall.
5. Guard: if original bands can't be extracted (legacy grading docs), skip clamp — never throw.

## Success Criteria

- [ ] Fresh rewrite: AI band below original is raised to original; overall recomputed.
- [ ] Cached rewrite with a criterion below original is re-clamped and persisted on read.
- [ ] Prompt includes original per-criterion scores and the floor rule.
- [ ] Missing/legacy original bands do not throw; rewrite still returns.
- [ ] `pnpm --filter @writebuddy/api test` for touched specs passes; typecheck green.

## Risk Assessment

- Legacy grading docs without `.band` → extractor returns null-safe, clamp skipped. Mitigation: explicit guard + test.
- Double persistence on cache read (extra write) → only write when `cacheUpdates` non-empty (existing pattern).
- Rollback: revert the 4 source files; contract shape unchanged so no data migration needed.
