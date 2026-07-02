# Grading Calibration Rerun Failed

Generated: 2026-07-02T12:31:27+07:00

## Summary

User requested rerun because previous full eval failure may have been network-related. Rerun completed, but candidate still failed acceptance. Do not start teacher review.

## Result

| Metric | Result | Gate |
| --- | ---: | --- |
| Rows | 60 | 60 expected |
| Successful rows | 13 | must preserve reliability |
| Provider failure | 78.3% | must be <= baseline 0.0% |
| Parse failure | 0.0% | pass |
| Schema failure | 0.0% | pass |
| Overall MAE | 0.54 | must be <= 0.50 |
| Within 0.5 | 76.9% | pass |
| High-band MAE | 0.79 | must be <= 0.75 |
| Low/mid MAE | 0.25 | pass |
| Quote alignment | 83.3% | must be >= 95% |

## Artifacts

- Raw JSONL: `apps/api/src/grading-evals/output/grading-eval-20260702T121702-rerun.jsonl`
- Report: `plans/260630-1429-grading-calibration-improvement/reports/calibrated-20260702-evidence-first-rerun/grading-eval-report.md`
- Details: `plans/260630-1429-grading-calibration-improvement/reports/calibrated-20260702-evidence-first-rerun/grading-eval-details.csv`
- Decision: `plans/260630-1429-grading-calibration-improvement/reports/grading-calibration-decision.md`

## Decision

`iterate-prompt`

Rerun does not reverse prior decision. Provider reliability remains far worse than baseline, and high-band plus quote gates still fail on successful rows. Phase 5 remains in-progress.

## Open Questions

- Should next work shorten/split the enriched output contract, harden the eval runner, or both?
