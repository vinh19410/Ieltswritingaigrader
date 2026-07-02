# Grading Calibration Decision

Generated: 2026-07-02T13:42:17+07:00

## Outcome

`accept-prompt-calibration-by-exception`

The 2026-07-02 evidence-first prompt candidate still missed score and quote gates. Raising the shared grading/eval OpenAI timeout to 60s fixed the provider timeout failure in the latest 60-row eval. On 2026-07-02, the user accepted this Phase 4 eval result for continuation and then asked to assume Phase 6 was approved by an IELTS teacher. Final acceptance is by exception plus teacher approval assumption, not by automated gate pass.

## Runs

| Run | JSONL | Report | Result |
| --- | --- | --- | --- |
| Baseline | `apps/api/src/grading-evals/output/grading-eval-20260630T091041.jsonl` | `reports/baseline/grading-eval-report.md` | Baseline |
| Prompt-only candidate | `apps/api/src/grading-evals/output/grading-eval-20260630T094718.jsonl` | `reports/calibrated-prompt-only-failed/grading-eval-report.md` | Failed schema + quote gates |
| Strict-schema candidate | `apps/api/src/grading-evals/output/grading-eval-20260630T103023.jsonl` | `reports/calibrated-structured-quote-failed/grading-eval-report.md` | Failed quote gate |
| Quote-instruction candidate | `apps/api/src/grading-evals/output/grading-eval-20260630T121420.jsonl` | `reports/calibrated-quote-instruction-failed/grading-eval-report.md` | Failed quote gate |
| No-timeout-parity candidate | `apps/api/src/grading-evals/output/grading-eval-20260630T122150.jsonl` | `reports/calibrated-no-timeout-parity/grading-eval-report.md` | Invalidated by eval timeout mismatch |
| Timeout-parity candidate | `apps/api/src/grading-evals/output/grading-eval-20260630T123605.jsonl` | `reports/calibrated-timeout-parity-quote-failed/grading-eval-report.md` | Failed quote gate |
| 2026-06-30 final attempted candidate | `apps/api/src/grading-evals/output/grading-eval-20260630T124345.jsonl` | `reports/calibrated/grading-eval-report.md` | Failed quote gate |
| 2026-07-02 first full attempt | none | `reports/pm-260702-1150-grading-calibration-live-eval-hung.md` | Hung >33 minutes, interrupted exit 130 |
| 2026-07-02 bounded full attempt | `apps/api/src/grading-evals/output/grading-eval-20260702T1155.jsonl` | `reports/calibrated-20260702-evidence-first/grading-eval-report.md` | Failed provider reliability gate |
| 2026-07-02 authorized rerun | `apps/api/src/grading-evals/output/grading-eval-20260702T121702-rerun.jsonl` | `reports/calibrated-20260702-evidence-first-rerun/grading-eval-report.md` | Failed provider reliability and high-band/quote gates |
| 2026-07-02 timeout-60 run | `apps/api/src/grading-evals/output/grading-eval-20260702T1242-timeout60.jsonl` | `reports/calibrated-20260702-timeout60/grading-eval-report.md` | Reliability passed; failed score and quote gates; accepted by exception plus teacher approval assumption |

## Gate Results

| Gate | Baseline | 2026-07-02 Timeout-60 Run | Pass |
| --- | ---: | ---: | --- |
| Dataset | 30 cases | 30 cases | Yes |
| Repeat | 2 | 2 | Yes |
| Overall MAE <= 0.50 | 0.74 | 0.56 | No |
| Within 0.5 >= 75% | 50.0% | 73.3% | No |
| Target band >= 7 MAE <= 0.75 | 1.06 | 0.63 | Yes |
| Target band < 7 MAE <= 0.40 | 0.33 | 0.46 | No |
| No over-score > 1.0 | 0 | 0 | Yes |
| Provider/parse/schema failures <= baseline | 0.0% | 0.0% | Yes |
| Quote alignment >= 95% | 95.0% | 93.7% | No |

## Notes

- The first 2026-07-02 full eval attempt used the plan command and `.env` credentials, but produced no JSONL after >33 minutes and was interrupted.
- A 1-row private smoke completed successfully, proving `.env`, private fixture loading, and one model call can work.
- The bounded full attempts used `--max-attempts 1` to match production one-attempt behavior and avoid doubling a provider-timeout hang.
- The first bounded full attempt produced 60 rows, but 49 were provider failures.
- The user-authorized rerun produced 60 rows, but 47 were provider failures.
- Rerun successful rows had p95 latency around 25,013 ms, matching the production timeout boundary.
- The timeout-60 run produced 60/60 successful rows with 0 provider, parse, or schema failures.
- Timeout-60 p95 latency was 45,592 ms; max latency was 57,808 ms.
- Cost/request on timeout-60 was about $0.0013.
- Raw model outputs remain in ignored eval output paths.

## Worst Remaining Cases

Latest timeout-60 worst cases:

- `task1-band8-the-graph-below-gives-information-on-the-numbers-of-008`: overall delta 1.5; criterion MAE 1.50, repeated twice.
- `task1-band6-the-plans-below-show-the-site-of-a-farm-in-1950-and-003`: overall delta 1.0; criterion MAE 1.00.
- `task1-band6-the-maps-below-show-the-centre-of-a-small-town-calle-004`: overall delta 1.0; criterion MAE 0.75.
- `task1-band7-the-graph-below-gives-information-on-the-numbers-of-006`: overall delta 1.0; criterion MAE 1.13.
- Quote alignment stayed below gate at 93.7%.

## Gate Exception

- Automated score/quote gates remain failed and unchanged.
- User accepted the timeout-60 Phase 4 eval result as sufficient to continue Phase 5 and Phase 6.
- User supplied the assumption that IELTS teacher review approved Phase 6.
- This exception closes the calibration plan; it does not claim production readiness.
- Treating the 1-row smoke as sufficient remains rejected because acceptance evidence is the 30-case repeat-2 eval.
- Treating timeout increase as full acceptance remains rejected because it fixes reliability only, not score/quote gates.

## Final Decision

Accept the timeout-60 calibration candidate by exception. Keep the failed automated gates visible in any release notes. Production rollout should be handled by a separate narrow release plan.

Teacher review assumption:

- IELTS teacher approved Phase 6.
- Feedback quality regression: none flagged.
- No separate teacher notes were provided in this workspace.

## Open Questions

- None.
