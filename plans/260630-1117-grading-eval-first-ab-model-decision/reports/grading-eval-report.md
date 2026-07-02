# Grading Eval Report

Generated: 2026-06-30T07:16:39.271Z
Command: `pnpm --filter @writebuddy/api score:grading-eval -- --input src/grading-evals/fixtures/private/cases.json --runs src/grading-evals/output/grading-eval-20260630T070813.jsonl --report-dir ../../plans/260630-1117-grading-eval-first-ab-model-decision/reports`
Run output: `src/grading-evals/output/grading-eval-20260630T070813.jsonl`
Expected case count: 20
Models: gpt-4o-mini, gpt-5.4-mini

## Model Metrics

| Model | Cases | Missing runs | Requests | Success | Overall MAE | Within 0.5 | Provider fail | Parse fail | Schema fail | p95 latency | Cost/request | Cost/100 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| gpt-4o-mini | 20/20 | 0 | 20 | 20 | 0.63 | 65.0% | 0.0% | 0.0% | 0.0% | 23911 | $0.0009 | $0.0909 |
| gpt-5.4-mini | 20/20 | 0 | 20 | 20 | 1.00 | 25.0% | 0.0% | 0.0% | 0.0% | 9383 | $0.0072 | $0.7230 |

## Worst Cases

### gpt-4o-mini

- task1-band75-the-chart-below-gives-information-about-how-families-007: overall delta 1.5; criterion MAE 1.38
- task1-band8-the-graph-below-gives-information-on-the-numbers-of-008: overall delta 1.5; criterion MAE 1.75
- task2-band75-the-position-of-women-has-changed-a-great-deal-in-ma-019: overall delta 1.5; criterion MAE 1.00
- task1-band7-the-graph-below-gives-information-on-the-numbers-of-006: overall delta 1.0; criterion MAE 1.13
- task2-band7-tourism-is-one-of-the-fastest-growing-industries-and-017: overall delta 1.0; criterion MAE 1.13

### gpt-5.4-mini

- task1-band6-the-plans-below-show-the-site-of-a-farm-in-1950-and-003: overall delta 1.5; criterion MAE 1.13
- task1-band6-the-maps-below-show-the-centre-of-a-small-town-calle-004: overall delta 1.5; criterion MAE 1.50
- task1-band7-the-graph-below-gives-information-on-the-numbers-of-006: overall delta 1.5; criterion MAE 1.75
- task1-band8-the-graph-below-gives-information-on-the-numbers-of-008: overall delta 1.5; criterion MAE 1.50
- task2-band75-the-position-of-women-has-changed-a-great-deal-in-ma-019: overall delta 1.5; criterion MAE 1.25

## Missing Matrix Cells

### gpt-4o-mini

- None.

### gpt-5.4-mini

- None.


## Notes

- Full essay text is intentionally omitted from this report.
- Raw model outputs stay in the ignored eval output path.
- Human feedback review template generated for optional blind review.

## Open Questions

- Is the private dataset large enough for a switch decision?
- Should a human reviewer blind-rank sampled feedback before changing model policy?