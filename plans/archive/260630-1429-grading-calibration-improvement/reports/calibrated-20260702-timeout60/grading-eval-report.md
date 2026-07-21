# Grading Eval Report

Generated: 2026-07-02T05:58:22.852Z
Command: `pnpm --filter @writebuddy/api score:grading-eval -- --input src/grading-evals/fixtures/private/cases.json --runs src/grading-evals/output/grading-eval-20260702T1242-timeout60.jsonl --report-dir ../../plans/260630-1429-grading-calibration-improvement/reports/calibrated-20260702-timeout60`
Run output: `src/grading-evals/output/grading-eval-20260702T1242-timeout60.jsonl`
Expected case count: 30
Models: gpt-4o-mini

## Model Metrics

| Model | Cases | Missing runs | Requests | Success | Overall MAE | Within 0.5 | Provider fail | Parse fail | Schema fail | p95 latency | Cost/request | Cost/100 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| gpt-4o-mini | 30/30 | 0 | 60 | 60 | 0.56 | 73.3% | 0.0% | 0.0% | 0.0% | 45592 | $0.0013 | $0.1260 |

## Worst Cases

### gpt-4o-mini

- task1-band8-the-graph-below-gives-information-on-the-numbers-of-008: overall delta 1.5; criterion MAE 1.50
- task1-band8-the-graph-below-gives-information-on-the-numbers-of-008: overall delta 1.5; criterion MAE 1.50
- task1-band6-the-plans-below-show-the-site-of-a-farm-in-1950-and-003: overall delta 1.0; criterion MAE 1.00
- task1-band6-the-maps-below-show-the-centre-of-a-small-town-calle-004: overall delta 1.0; criterion MAE 0.75
- task1-band7-the-graph-below-gives-information-on-the-numbers-of-006: overall delta 1.0; criterion MAE 1.13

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