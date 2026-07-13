---
phase: 1
title: "Baseline and Scoring Contracts"
status: completed
priority: P1
effort: "4h"
dependencies: []
---

# Phase 1: Baseline and Scoring Contracts

## Overview

Create explicit legacy/public versus generated-output band schemas and one deterministic overall-band calculation boundary.

## Context Links

- `packages/contracts/src/grading-contracts.ts:47` currently uses one half-band schema for criteria and overall.
- `packages/contracts/src/submission-history-contracts.ts:44` reuses the public grading response for saved replay.
- `apps/api/src/grading/grading-rewrite-score-metadata.ts:31` already derives upgraded overall with `Math.round(average * 2) / 2`.

## Requirements

- Public/replay schemas continue accepting `.5` criterion scores from saved legacy rows.
- New AI grading and rewrite output schemas require integer criterion bands `4..9`.
- Overall output schema remains `4..9` in `0.5` increments.
- Do not round invalid generated criteria into validity.

## Related Code Files

| Action | File | Purpose |
|---|---|---|
| Modify | `packages/contracts/src/grading-contracts.ts` | Separate legacy/public, generated criterion, and overall validation. |
| Modify | `packages/contracts/src/index.ts` | Export generated schemas/helpers only if needed by API/eval. |
| Create or modify | `apps/api/src/grading/grading-band-scores.ts` | Deterministic four-criterion overall calculation and narrow score helpers. |
| Modify | `apps/api/src/grading/grading-rewrite-score-metadata.ts` | Reuse shared calculator while retaining legacy half-band cache checks. |
| Modify | focused contract/rewrite score tests | Lock new versus legacy validation behavior. |

## Tests Before

1. Add failing tests proving generated original/rewrite schemas reject `6.5` criteria and accept integer `4..9`.
2. Add passing legacy replay tests proving `.5` criteria and `.5` overall remain readable.
3. Add calculator table tests for averages producing integer and half-band overall values, including quarter averages.

## Refactor

1. Keep current public `gradingResponseSchema` and rewrite response compatibility for replay.
2. Add generated-output schemas that reuse non-score fields but replace criterion band validation with integers.
3. Centralize overall derivation without changing persisted legacy values on read.
4. Keep types structurally compatible for existing API/web consumers.

## Tests After

- Boundary values `4`, `9`, invalid `3`, `10`, `6.5`, `NaN` where applicable.
- Overall examples: `[5,6,6,5] -> 5.5`, `[7,7,7,8] -> 7.5`, `[8,8,8,9] -> 8.5`.
- Legacy submission detail with criterion `.5` parses/replays unchanged.

## Regression Gate

- `pnpm --filter @writebuddy/contracts build`
- `pnpm --filter @writebuddy/contracts typecheck`
- focused grading score metadata/contract tests

## Risks and Rollback

- Risk: tightening the public schema would break legacy history. Mitigation: generated-only schemas; explicit replay tests.
- Rollback: revert generated-schema consumers while leaving public legacy schema untouched.

## Success Criteria

- [x] Generated versus legacy score validation is explicit and tested.
- [x] One deterministic overall calculator is used by later phases.
- [x] No consumer-facing type break or new dependency.

## Open Questions

None.
