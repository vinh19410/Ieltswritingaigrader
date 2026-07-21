# Grading Calibration Eval Failed

Generated: 2026-07-02T12:05:57+07:00

## Summary

Phase 4 completed for the 2026-07-02 evidence-first candidate. The candidate failed acceptance and should not move to teacher review.

## Result

| Metric | Result | Gate |
| --- | ---: | --- |
| Rows | 60 | 60 expected |
| Successful rows | 11 | must preserve reliability |
| Provider failure | 81.7% | must be <= baseline 0.0% |
| Parse failure | 0.0% | pass |
| Schema failure | 0.0% | pass |
| Overall MAE | 0.73 | must be <= 0.50 |
| Within 0.5 | 72.7% | must be >= 75% |
| Quote alignment | 90.9% | must be >= 95% |

## Artifacts

- Raw JSONL: `apps/api/src/grading-evals/output/grading-eval-20260702T1155.jsonl`
- Report: `plans/260630-1429-grading-calibration-improvement/reports/calibrated-20260702-evidence-first/grading-eval-report.md`
- Details: `plans/260630-1429-grading-calibration-improvement/reports/calibrated-20260702-evidence-first/grading-eval-details.csv`
- Decision: `plans/260630-1429-grading-calibration-improvement/reports/grading-calibration-decision.md`

## Decision

`iterate-prompt`

Reliability failed before teacher review. Phase 5 is reopened to diagnose prompt/output size, runner resiliency, or response-format hardening before another full eval.

## Open Questions

- Should next work shorten/split the enriched output contract, harden the eval runner, or both?
