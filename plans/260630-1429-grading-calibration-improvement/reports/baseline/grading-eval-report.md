# Grading Eval Report

Generated: 2026-06-30T09:18:00.077Z
Command: `pnpm --filter @writebuddy/api score:grading-eval -- --input src/grading-evals/fixtures/private/cases.json --runs src/grading-evals/output/grading-eval-20260630T091041.jsonl --report-dir ../../plans/260630-1429-grading-calibration-improvement/reports/baseline`
Run output: `src/grading-evals/output/grading-eval-20260630T091041.jsonl`
Expected case count: 30
Models: gpt-4o-mini

## Model Metrics

| Model | Cases | Missing runs | Requests | Success | Overall MAE | Within 0.5 | Provider fail | Parse fail | Schema fail | p95 latency | Cost/request | Cost/100 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| gpt-4o-mini | 30/30 | 0 | 60 | 60 | 0.74 | 50.0% | 0.0% | 0.0% | 0.0% | 13603 | $0.0009 | $0.0885 |

## Worst Cases

### gpt-4o-mini

- task1-band8-the-graph-below-gives-information-on-the-numbers-of-008: overall delta 2.0; criterion MAE 2.00
- task1-band8-the-graph-below-gives-information-on-the-numbers-of-008: overall delta 2.0; criterion MAE 2.00
- task2-band75-the-position-of-women-has-changed-a-great-deal-in-ma-019: overall delta 1.5; criterion MAE 1.50
- task2-band8-it-is-important-for-everyone-including-young-people-020: overall delta 1.5; criterion MAE 1.13
- task1-band75-the-pie-charts-below-show-how-working-adults-in-a-particul-023: overall delta 1.5; criterion MAE 1.25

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