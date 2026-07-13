---
phase: 2
title: "Original Grading Derivation"
status: completed
priority: P1
effort: "5h"
dependencies: [1]
---

# Phase 2: Original Grading Derivation

## Overview

Make the original grading path accept only integer generated criteria and replace model overall with backend-derived overall before alignment, persistence, response, and eval reuse.

## Context Links

- `apps/api/src/grading/grading.service.ts:151` validates model JSON through the public response schema.
- `apps/api/src/grading/grading.service.ts:164` builds the response and `:177` persists model `overallBand` unchanged.
- `apps/api/src/grading/grading-prompt-builder.ts:68` and `:185` instruct half-band criteria; `:311` asks the model to calculate overall.

## Requirements

- Generated criteria integer `4..9`; invalid half-band criteria fail validation rather than round.
- Backend ignores or removes model-provided overall and derives it from validated criteria.
- Returned and persisted overall are identical.
- Full Test and file grading inherit behavior through existing `GradingService` without separate logic.

## Related Code Files

| Action | File | Purpose |
|---|---|---|
| Modify | `apps/api/src/grading/grading.service.ts` | Validate generated shape and derive overall before persistence/return. |
| Modify | `apps/api/src/grading/grading-prompt-builder.ts` | Request integer criteria and stop asking model for overall arithmetic. |
| Modify | `apps/api/src/grading/grading.service.spec.ts` | Schema, prompt, and invalid-output tests. |
| Modify | `apps/api/src/grading/grading-result-persistence.spec.ts` | Prove derived overall persists/replays and legacy rows stay unchanged. |

## Tests Before

1. Change current half-band acceptance test into generated-schema rejection coverage.
2. Add service test with deliberately wrong model overall and integer criteria; expect derived response/persistence value.
3. Add prompt assertions forbidding `0.5 increments`, half-band guidance, and model overall calculation.
4. Preserve a saved legacy `.5` criterion replay test.

## Refactor

1. Parse model JSON with generated grading schema excluding public `essay` and untrusted overall.
2. Calculate overall once from four validated integer criterion bands.
3. Build normalized grading result with derived overall before error alignment and persistence.
4. Update prompt JSON example and scoring rules to integer criterion language only.

## Tests After

- Wrong/missing model overall cannot affect normalized response.
- Half-band generated criterion fails with diagnostic path; integer edge bands pass.
- Persistence stores derived overall and original integer criteria.
- Legacy saved row with `.5` criteria is returned unchanged by submissions replay.

## Regression Gate

- `pnpm --filter @writebuddy/api test:grading`
- `pnpm --filter @writebuddy/api typecheck`
- `pnpm --filter @writebuddy/contracts typecheck`

## Risks and Rollback

- Risk: prompt/model may initially return half bands, increasing schema failures. Mitigation: explicit prompt examples, diagnostics, eval gate.
- Risk: removing overall from prompt changes token/output shape. Mitigation: accept/strip a supplied field but never trust it, if compatibility requires.
- Rollback: restore generated validator/prompt while preserving tests that prove public replay remains legacy-compatible.

## Success Criteria

- [x] New original criteria are integer-only.
- [x] Original overall is backend-derived for response and persistence.
- [x] File and Full Test routes share the same normalized behavior.

## Open Questions

None.
