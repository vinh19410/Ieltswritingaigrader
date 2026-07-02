# PM Status: Grading Calibration Iterate Prompt

Generated: 2026-06-30T19:54:00+07:00

## Summary

Automated score metrics improved, but latest production-timeout-aligned candidate failed quote-alignment gate. Active grading prompt/runtime candidate rolled back. Eval harness timeout parity kept.

## Current State

| Phase | Status | Note |
| --- | --- | --- |
| 1 Audit | Complete | Error profile established |
| 2 Dataset/baseline | Complete | 30 cases, repeat 2 baseline |
| 3 Prompt calibration | In Progress | Candidate rolled back after quote gate failure |
| 4 Regression gate | Complete | Latest run failed quote gate |
| 5 Output hardening | Complete | Attempted, not retained as accepted runtime change |
| 6 Teacher review | Pending | Blocked until automated gates pass |

## Latest Attempt

- Run: `apps/api/src/grading-evals/output/grading-eval-20260630T124345.jsonl`
- Report: `plans/260630-1429-grading-calibration-improvement/reports/calibrated/grading-eval-report.md`
- Overall MAE: 0.38
- Within 0.5: 91.7%
- High-band MAE: 0.44
- Low/mid MAE: 0.31
- Provider/parse/schema failures: 0
- Quote alignment: 90.8%
- Outcome: `iterate-prompt`

## Completed This Session

- Implemented prompt calibration candidates.
- Added eval OpenAI timeout parity: 13,000 ms.
- Ran multiple repeat-2 evals and preserved failed candidate reports.
- Reverted failed active grading prompt/runtime candidate.
- Updated decision report, plan status, changelog, roadmap, architecture, and codebase summary.

## Validation

- `pnpm --filter @writebuddy/contracts build`
- `pnpm --filter @writebuddy/contracts typecheck`
- `pnpm --filter @writebuddy/api test:grading-evals`
- `pnpm --filter @writebuddy/api exec node --import tsx --test src/grading/grading.service.spec.ts`
- `pnpm --filter @writebuddy/api typecheck`

## Next

- Decide next prompt/output strategy for error examples.
- Rerun Phase 4 only after a concrete candidate change.
- Do not start teacher review until quote alignment >= 95%.

## Open Questions

- Should next iteration stay prompt-only, or revise error-example output contract?
