---
phase: 4
title: "Eval Validation and Release Evidence"
status: completed
priority: P1
effort: "3h"
dependencies: [2, 3]
---

# Phase 4: Eval Validation and Release Evidence

## Overview

Update eval contracts and evidence so integer-output compliance is measured without rewriting historical teacher targets, then run focused and workspace gates plus a live grading eval.

## Context Links

- `apps/api/src/grading-evals/grading-eval-contracts.ts:8` currently uses one half-band schema for targets and generated output.
- `apps/api/src/grading-evals/grading-eval-contracts.ts:38` reuses the public grading response for model output.
- `apps/api/src/grading-evals/grading-eval-metrics.ts:94` measures criterion deltas and `:100` trusts output overall.
- `apps/api/src/grading-evals/fixtures/sample-cases.json:26` contains historical/synthetic half-band target criteria.
- Completed calibration plan documents prior automated score/quote gate failures accepted only by exception; do not claim production release from this eval alone.

## Requirements

- Eval generated-output schema requires integer criteria and uses backend-derived overall.
- Teacher/reference targets may retain `.5` values; they are labels, not newly generated product scores, and must not be silently rounded.
- Metrics/report expose integer-output compliance or guarantee it through schema-success evidence and document the contract change.
- Live eval completion and calibration deltas are reviewed; teacher/product release gate remains explicit.

## Related Code Files

| Action | File | Purpose |
|---|---|---|
| Modify | `apps/api/src/grading-evals/grading-eval-contracts.ts` | Split target/reference bands from generated output validation. |
| Modify | `apps/api/src/grading-evals/call-grading-model.ts` | Normalize derived overall after generated validation. |
| Modify | `apps/api/src/grading-evals/grading-eval-metrics.ts` | Score normalized output and expose compliance evidence if needed. |
| Modify | `apps/api/src/grading-evals/write-grading-eval-report.ts` | Report contract/calibration impact. |
| Modify | eval tests and safe sample fixtures | Integer generated-output cases; preserve reference labels unless explicitly reviewed. |
| Create | `plans/260713-0840-enforce-integer-ielts-criterion-bands/reports/grading-eval-impact.md` | Commands, output path, metrics delta, release caveat. |

## Tests Before

1. Add eval output test rejecting half-band generated criteria while accepting half-band teacher targets.
2. Add wrong model overall fixture and expect normalized derived overall in output/metrics.
3. Add report assertion that contract compliance and calibration caveat are visible.
4. Keep sequential contracts build before eval tests to avoid the verified workspace race.

## Refactor

1. Split eval target schema from generated model output schema.
2. Normalize model output with the same overall calculator as production grading.
3. Update metrics/report fixtures without retrospectively rounding teacher labels.
4. Run safe dry-run, focused tests, then live eval using existing ignored private fixture when access is available.

## Tests After

- `pnpm --filter @writebuddy/contracts build && pnpm --filter @writebuddy/api test:grading-evals`
- `pnpm --filter @writebuddy/api test:grading`
- `pnpm --filter @writebuddy/api typecheck`
- `pnpm run typecheck`
- `pnpm run check`
- `pnpm --filter @writebuddy/api eval:grading -- --input src/grading-evals/fixtures/sample-cases.json --dry-run`
- Live private eval with bounded attempts and existing 60s timeout; redact outputs in GitHub comments.

## Regression Gate

- All local tests/build/typechecks pass with zero hidden failures.
- Live eval writes complete JSONL and scored report, or exact external blocker is recorded.
- Review compares reliability, schema failure, score MAE, within-0.5, and quote-alignment evidence with prior accepted calibration caveats.

## Risks and Rollback

- Risk: integer criteria shift MAE distribution versus half-band teacher targets. Mitigation: keep targets unchanged, report deltas, require teacher/product review before release.
- Risk: live eval depends on provider/service/secrets. Mitigation: bounded command, external blocker reporting; never weaken local gates.
- Rollback: revert generated-output contract/prompt changes; no data migration is needed.

## Success Criteria

- [x] Eval validates integer generated criteria and derived overall.
- [x] Focused/workspace gates pass.
- [x] Eval impact report contains reproducible evidence and release caveat.
- [x] PR metadata provides the dependency coordinates needed by issue #25.

## Open Questions

None.
