# Grading Calibration Timeout 60 Score Failed

Generated: 2026-07-02T12:58:56+07:00

## Summary

User requested raising timeout to 60s and rerunning the full 60-row private eval. Reliability passed. Acceptance still failed on score and quote gates. Do not start teacher review.

## Change

- Changed shared grading/eval OpenAI timeout from 25s to 60s.
- File: `apps/api/src/grading/grading-openai-runtime.ts`
- Eval still used `--repeat 2`, `--max-attempts 1`, `gpt-4o-mini`, private cases.

## Result

| Metric | Result | Gate |
| --- | ---: | --- |
| Rows | 60 | 60 expected |
| Successful rows | 60 | pass |
| Provider failure | 0.0% | pass |
| Parse failure | 0.0% | pass |
| Schema failure | 0.0% | pass |
| Overall MAE | 0.56 | must be <= 0.50 |
| Within 0.5 | 73.3% | must be >= 75% |
| High-band MAE | 0.63 | pass |
| Low/mid MAE | 0.46 | must be <= 0.40 |
| Over-score > 1.0 | 0 | pass |
| Quote alignment | 93.7% | must be >= 95% |
| p95 latency | 45,592 ms | informational |
| Max latency | 57,808 ms | informational |

## Validation

- `pnpm --filter @writebuddy/api test:grading` passed.
- `pnpm --filter @writebuddy/api test:grading-evals` passed.
- `pnpm --filter @writebuddy/api typecheck` passed.

## Artifacts

- Raw JSONL: `apps/api/src/grading-evals/output/grading-eval-20260702T1242-timeout60.jsonl`
- Report: `plans/260630-1429-grading-calibration-improvement/reports/calibrated-20260702-timeout60/grading-eval-report.md`
- Details: `plans/260630-1429-grading-calibration-improvement/reports/calibrated-20260702-timeout60/grading-eval-details.csv`
- Decision: `plans/260630-1429-grading-calibration-improvement/reports/grading-calibration-decision.md`

## Decision

`iterate-prompt`

Timeout 60s fixed provider reliability but did not pass automated acceptance. Next work should keep the reliability fix and tune prompt scoring/quote behavior before teacher review.

## Open Questions

- None.
