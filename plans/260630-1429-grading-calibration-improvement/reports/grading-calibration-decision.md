# Grading Calibration Decision

Generated: 2026-06-30T12:55:00+07:00

## Outcome

`iterate-prompt`

The final production-timeout-aligned candidate improved score accuracy but failed the quote-alignment gate. The prompt/runtime calibration changes were reverted from active code. Keep the reports and iterate before teacher review.

## Runs

| Run | JSONL | Report | Result |
| --- | --- | --- | --- |
| Baseline | `apps/api/src/grading-evals/output/grading-eval-20260630T091041.jsonl` | `reports/baseline/grading-eval-report.md` | Baseline |
| Prompt-only candidate | `apps/api/src/grading-evals/output/grading-eval-20260630T094718.jsonl` | `reports/calibrated-prompt-only-failed/grading-eval-report.md` | Failed schema + quote gates |
| Strict-schema candidate | `apps/api/src/grading-evals/output/grading-eval-20260630T103023.jsonl` | `reports/calibrated-structured-quote-failed/grading-eval-report.md` | Failed quote gate |
| Quote-instruction candidate | `apps/api/src/grading-evals/output/grading-eval-20260630T121420.jsonl` | `reports/calibrated-quote-instruction-failed/grading-eval-report.md` | Failed quote gate |
| No-timeout-parity candidate | `apps/api/src/grading-evals/output/grading-eval-20260630T122150.jsonl` | `reports/calibrated-no-timeout-parity/grading-eval-report.md` | Invalidated by eval timeout mismatch |
| Timeout-parity candidate | `apps/api/src/grading-evals/output/grading-eval-20260630T123605.jsonl` | `reports/calibrated-timeout-parity-quote-failed/grading-eval-report.md` | Failed quote gate |
| Final attempted candidate | `apps/api/src/grading-evals/output/grading-eval-20260630T124345.jsonl` | `reports/calibrated/grading-eval-report.md` | Failed quote gate |

## Gate Results

| Gate | Baseline | Final Attempt | Pass |
| --- | ---: | ---: | --- |
| Dataset | 30 cases | 30 cases | Yes |
| Repeat | 2 | 2 | Yes |
| Overall MAE <= 0.50 | 0.74 | 0.38 | Yes |
| Within 0.5 >= 75% | 50.0% | 91.7% | Yes |
| Target band >= 7 MAE <= 0.75 | 1.06 | 0.44 | Yes |
| Target band < 7 MAE <= 0.40 | 0.33 | 0.31 | Yes |
| No over-score > 1.0 | 0 | 0 | Yes |
| Provider/parse/schema failures <= baseline | 0.0% | 0.0% | Yes |
| Quote alignment >= 95% | 95.0% | 90.8% | No |

## Notes

- All attempted candidates kept `gpt-4o-mini`; no model switch.
- Eval runner now uses the same 13,000 ms OpenAI timeout as production grading.
- Final attempted candidate p95 latency: 25,415 ms. Baseline p95 latency: 13,603 ms.
- Final attempted candidate cost/request: $0.0009. Baseline cost/request: $0.0009.
- Active production grading prompt/runtime was reverted because the quote gate failed.

## Worst Remaining Cases

- `task1-band8-the-graph-below-gives-information-on-the-numbers-of-008`: still under-scored by up to 2.0.
- `task1-band75-the-chart-below-gives-information-about-how-families-007`: one repeat under-scored by 1.0.
- `task2-band65-smoking-can-cause-serious-illnesses-and-should-be-ma-015`: one repeat under-scored by 1.0.
- `task1-band8-the-graph-below-shows-the-number-of-shops-that-closed-and-025`: one repeat under-scored by 1.0.
- Maximum over-score is +0.5, so over-score risk gate passes.

## Rejected Options

- Accept prompt-only candidate: rejected due 3.3% schema failure and 92.3% quote alignment.
- Accept strict-schema candidate: rejected due 90.3% quote alignment.
- Accept quote-instruction-only candidate: rejected due 92.4% quote alignment.
- Accept no-timeout-parity candidate: rejected because eval did not mirror production timeout.
- Accept timeout-parity candidates: rejected due quote alignment below 95%.
- Relax quote gate: rejected by validated plan policy.

## Next Action

Iterate prompt or output architecture before teacher review. Next candidate must run with production timeout parity and pass the same fixed gates.

Suggested next focus:

- Preserve high-band scoring improvement while lowering error-example quote pressure.
- Consider whether the eval metric should separately report row-average and example-weighted quote alignment.
- Do not move to teacher review until quote alignment is >= 95%.

## Open Questions

- Should next iteration target prompt wording only, or change the product/eval contract for error examples?
