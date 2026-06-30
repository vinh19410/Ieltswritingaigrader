# Model Decision Report

Date: 2026-06-30

## Recommendation

`keep-current-model`.

Do not switch production grading from `gpt-4o-mini` to `gpt-5.4-mini` based on the 2026-06-30 private eval run.

`gpt-4o-mini` has better score accuracy and much lower estimated cost. `gpt-5.4-mini` is faster in this run, but its scoring quality is worse enough that the latency gain does not justify a switch.

## Evidence

| Gate | Current result |
| --- | --- |
| Dataset size | 20 private teacher-scored cases |
| Model comparison | `gpt-4o-mini` vs `gpt-5.4-mini`, one repeat |
| Score accuracy | `gpt-4o-mini` overall MAE 0.63 vs `gpt-5.4-mini` 1.00 |
| Within 0.5 band | `gpt-4o-mini` 65.0% vs `gpt-5.4-mini` 25.0% |
| Criterion MAE | `gpt-5.4-mini` worsens all four criterion MAEs |
| Feedback proxy | Quote alignment 95.5% vs 100.0%; weakness/suggestion counts roughly equal |
| Reliability | Both models 20/20 success; 0% provider, parse, schema failure |
| Latency | `gpt-5.4-mini` p95 9.4s vs `gpt-4o-mini` p95 23.9s |
| Cost | `gpt-5.4-mini` estimated $0.0072/request vs `gpt-4o-mini` $0.0009/request |

## Rejected Options

- Switch to `gpt-5.4-mini`: rejected because score accuracy regressed and cost is about 8x higher in local pricing assumptions.
- Switch because of lower p95 latency: rejected because latency is not the primary bottleneck if the candidate grades less accurately.
- Run live traffic A/B: rejected because the offline eval already shows a quality regression for this candidate.

## Next Scope

Keep `gpt-4o-mini` as the default.

Next useful work:

1. Review the worst `gpt-4o-mini` cases from `grading-eval-report.md`.
2. Decide whether to add a second repeat for stability, especially if future candidates are close.
3. If improving grading quality is still the goal, plan prompt/rubric calibration or better gold data before another model switch attempt.

## Open Questions

- Are 20 cases enough for a keep-current decision, or should we add 10 more cases before closing Phase 4?
- Should future candidates require `--repeat 2` before any switch decision?
- Is a human blind review still useful for the worst current-model cases, even though `gpt-5.4-mini` lost on score metrics?
