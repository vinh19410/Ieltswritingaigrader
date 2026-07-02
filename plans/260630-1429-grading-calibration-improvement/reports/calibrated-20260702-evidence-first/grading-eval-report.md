# Grading Eval Report

Generated: 2026-07-02T05:05:09.579Z
Command: `pnpm --filter @writebuddy/api score:grading-eval -- --input src/grading-evals/fixtures/private/cases.json --runs src/grading-evals/output/grading-eval-20260702T1155.jsonl --report-dir ../../plans/260630-1429-grading-calibration-improvement/reports/calibrated-20260702-evidence-first`
Run output: `src/grading-evals/output/grading-eval-20260702T1155.jsonl`
Expected case count: 30
Models: gpt-4o-mini

## Model Metrics

| Model | Cases | Missing runs | Requests | Success | Overall MAE | Within 0.5 | Provider fail | Parse fail | Schema fail | p95 latency | Cost/request | Cost/100 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| gpt-4o-mini | 30/30 | 0 | 60 | 11 | 0.73 | 72.7% | 81.7% | 0.0% | 0.0% | 25008 | $0.0012 | $0.1208 |

## Worst Cases

### gpt-4o-mini

- task1-band8-the-graph-below-gives-information-on-the-numbers-of-008: overall delta 1.5; criterion MAE 2.00
- task1-band8-the-graph-below-gives-information-on-the-numbers-of-008: overall delta 1.5; criterion MAE 2.00
- task1-band6-the-plans-below-show-the-site-of-a-farm-in-1950-and-003: overall delta 1.0; criterion MAE 1.00
- task1-band55-the-table-gives-information-about-the-average-hours-001: overall delta 0.5; criterion MAE 0.63
- task1-band6-the-plans-below-show-the-site-of-a-farm-in-1950-and-003: overall delta 0.5; criterion MAE 0.75

## Missing Matrix Cells

### gpt-4o-mini

- None.


## Notes

- Full essay text is intentionally omitted from this report.
- Raw model outputs stay in the ignored eval output path.
- Human feedback review template generated for optional blind review.

## Open Questions

- Is the private dataset large enough for a switch decision?
- Should a human reviewer blind-rank sampled feedback before changing model policy?