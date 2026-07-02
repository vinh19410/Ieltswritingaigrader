# Grading Eval Report

Generated: 2026-06-30T12:42:15.478Z
Command: `pnpm --filter @writebuddy/api score:grading-eval -- --input src/grading-evals/fixtures/private/cases.json --runs src/grading-evals/output/grading-eval-20260630T123605.jsonl --report-dir ../../plans/260630-1429-grading-calibration-improvement/reports/calibrated`
Run output: `src/grading-evals/output/grading-eval-20260630T123605.jsonl`
Expected case count: 30
Models: gpt-4o-mini

## Model Metrics

| Model | Cases | Missing runs | Requests | Success | Overall MAE | Within 0.5 | Provider fail | Parse fail | Schema fail | p95 latency | Cost/request | Cost/100 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| gpt-4o-mini | 30/30 | 0 | 60 | 60 | 0.38 | 90.0% | 0.0% | 0.0% | 0.0% | 23566 | $0.0009 | $0.0926 |

## Worst Cases

### gpt-4o-mini

- task1-band8-the-graph-below-gives-information-on-the-numbers-of-008: overall delta 1.5; criterion MAE 1.75
- task1-band8-the-graph-below-gives-information-on-the-numbers-of-008: overall delta 1.5; criterion MAE 2.00
- task2-band65-smoking-can-cause-serious-illnesses-and-should-be-ma-015: overall delta 1.0; criterion MAE 0.88
- task2-band7-tourism-is-one-of-the-fastest-growing-industries-and-017: overall delta 1.0; criterion MAE 1.38
- task1-band8-the-graph-below-shows-the-number-of-shops-that-closed-and-025: overall delta 1.0; criterion MAE 1.00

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