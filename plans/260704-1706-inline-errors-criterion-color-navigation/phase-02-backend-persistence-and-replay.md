---
phase: 2
title: "Backend Persistence And Replay"
status: completed
priority: P1
dependencies: [1]
effort: "2h"
---

# Phase 2: Backend Persistence And Replay

## Overview

Ensure criterion metadata survives server-side quote alignment, MongoDB persistence, and saved submission detail replay. This phase protects the backend boundary before web UI consumes the new field.

<!-- Updated: Validation Session 1 - preserve strict new schema while tolerating legacy rows only at replay or UI boundaries -->

## Requirements

- Functional: `alignGrammarErrorsToEssay()` preserves all non-text metadata on each matched example, especially `criterion`.
- Functional: `GradingService` persists criterion-aware `errors` without stripping fields.
- Functional: `SubmissionsService.findOne()` replays criterion-aware `errors`.
- Functional: old saved examples without criterion are safely tolerated at replay/UI boundaries; do not weaken the new AI output schema.
- Non-functional: no database migration required; additive field on nested MongoDB documents only.

## Architecture

```text
AI parsed data
  -> gradingResponseSchema.omit({ essay: true })
  -> alignGrammarErrorsToEssay(content, errors)
       copies example fields, updates text only when aligned
  -> grading_results.errors
  -> SubmissionsService.findOne().gradingResult.errors
```

The expected implementation should not special-case criterion in persistence if spread copies already preserve it. Tests are the source of truth.

## Related Code Files

- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/packages/contracts/src/grading-error-quote-alignment.ts`
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/grading/grading.service.spec.ts`
- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/grading/grading-result-persistence.spec.ts`
- Read/verify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/grading/grading.service.ts`
- Read/verify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/api/src/submissions/submissions.service.ts`

## Implementation Steps

1. Tests Before:
   - Add quote-alignment regression coverage where a matched example includes `criterion`; assert aligned output keeps that criterion after text normalization.
   - Add persistence/replay coverage in `grading-result-persistence.spec.ts` with at least two criteria in `errors[].examples[]`.
   - If old saved replay is parsed through a strict schema in tests, add a failing legacy fixture to document the chosen fallback.
2. Inspect `alignGrammarErrorsToEssay()`:
   - If it currently spreads the original example and overwrites only `text`, keep that pattern.
   - If it reconstructs examples manually, update it to retain `criterion`.
3. Verify `GradingService` persists `gradingResult.errors` after alignment. No separate persistence mapper should drop fields.
4. Verify `SubmissionsService.findOne()` returns `grading.errors` unchanged enough for the contract.
5. If legacy rows without criterion break runtime validation:
   - Add a small replay normalizer only in `SubmissionsService.findOne()` or web legacy helper.
   - Prefer explicit neutral/legacy handling over making new AI output criterion optional.
   - Do not synthesize a real IELTS criterion for missing legacy values.
6. Tests After:
   - Run focused grading service and persistence tests.
7. Regression Gate:
   - `pnpm --filter @writebuddy/api test:grading`
   - `pnpm --filter @writebuddy/api typecheck`

## Success Criteria

- [ ] Quote alignment preserves `criterion`.
- [ ] Persisted grading result test proves criterion survives MongoDB insert/replay path.
- [ ] Saved submission detail returns criterion-aware errors when the original result had criterion.
- [ ] No DB migration added.
- [ ] No scoring or quota behavior changed.

## Risk Assessment

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Alignment drops new metadata | UI loses colors despite schema success | Tests fail before implementation. |
| Legacy saved rows lack criterion | Saved history crash or empty navigator | Handle legacy explicitly with neutral fallback or replay normalizer; do not backfill a real IELTS criterion without source data. |
| Over-normalization rewrites AI intent | Wrong criterion label shown | Preserve model-provided criterion; only text alignment may alter `text`. |
