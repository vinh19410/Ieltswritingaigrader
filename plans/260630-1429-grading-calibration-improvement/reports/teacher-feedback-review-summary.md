# Teacher Feedback Review Summary

Generated: 2026-06-30T12:55:00+07:00

## Status

`blocked-before-teacher-review`

Automated eval gates do not pass after production timeout parity. Teacher review should wait until a candidate passes the quote-alignment gate.

## Review Input

- Latest attempted template: `plans/260630-1429-grading-calibration-improvement/reports/calibrated/human-feedback-review-template.csv`
- Latest attempted report: `plans/260630-1429-grading-calibration-improvement/reports/calibrated/grading-eval-report.md`
- Latest attempted run: `apps/api/src/grading-evals/output/grading-eval-20260630T124345.jsonl`

## Suggested Sample Focus

- Previous worst high-band under-score: `task1-band8-the-graph-below-gives-information-on-the-numbers-of-008`
- Improved high-band cases from final run.
- Low/mid guardrail cases with target band below 7.
- Any +0.5 over-score cases.
- Cases with quote alignment below 1.0 in `reports/calibrated/grading-eval-details.csv`.

## Review Questions

- Does Vietnamese feedback match IELTS descriptor evidence?
- Does feedback remain useful after stricter one-example error output?
- Are high-band essays still under-scored in a way a teacher would reject?
- Are low/mid essays over-rewarded?
- Are quoted error examples helpful and faithful to the essay text?

## Current Recommendation

Do not start release teacher review yet. Iterate the candidate until automated gates pass, especially quote alignment >= 95%.

## Open Questions

- Should the next iteration change prompt wording only, or revise the error-example output contract?
