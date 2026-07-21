# Grading Calibration Error Audit

Generated: 2026-06-30

Source data:
- Cases: `apps/api/src/grading-evals/fixtures/private/cases.json`
- Run: `apps/api/src/grading-evals/output/grading-eval-20260630T070813.jsonl`
- Model audited: `gpt-4o-mini`

Privacy:
- No essay text included.
- No teacher notes included.
- Case ids and band deltas only.

## Summary

The current prompt under-scores consistently, but the practical failure is concentrated in target band >= 7.

| Bucket | Cases | Overall MAE | Mean signed delta | Within 0.5 |
| --- | ---: | ---: | ---: | ---: |
| Target < 7 | 13 | 0.31 | -0.31 | 13/13 |
| Target >= 7 | 7 | 1.21 | -1.21 | 0/7 |
| Task 1 | 8 | 0.69 | -0.69 | 5/8 |
| Task 2 | 12 | 0.58 | -0.58 | 8/12 |

High-band criterion mean signed deltas:

| Criterion | Mean signed delta |
| --- | ---: |
| TR/TA | -1.36 |
| CC | -1.57 |
| LR | -1.00 |
| GRA | -1.14 |

Overall criterion mean signed deltas:

| Criterion | Mean signed delta |
| --- | ---: |
| TR/TA | -0.65 |
| CC | -0.98 |
| LR | -0.70 |
| GRA | -0.98 |

## Large Misses

All >= 1.0 overall misses are under-scores. No over-score >= 1.0 exists in this run.

| Case id | Task | Target | Predicted | Overall delta | TR/TA | CC | LR | GRA |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| task1-band75-the-chart-below-gives-information-about-how-families-007 | task1 | 7.5 | 6.0 | -1.5 | -1.5 | -1.5 | -1.0 | -1.5 |
| task1-band8-the-graph-below-gives-information-on-the-numbers-of-008 | task1 | 8.0 | 6.5 | -1.5 | -2.0 | -2.5 | -0.5 | -2.0 |
| task2-band75-the-position-of-women-has-changed-a-great-deal-in-ma-019 | task2 | 7.5 | 6.0 | -1.5 | -0.5 | -1.5 | -1.0 | -1.0 |
| task1-band7-the-graph-below-gives-information-on-the-numbers-of-006 | task1 | 7.0 | 6.0 | -1.0 | -1.0 | -1.5 | -1.0 | -1.0 |
| task2-band7-tourism-is-one-of-the-fastest-growing-industries-and-017 | task2 | 7.0 | 6.0 | -1.0 | -1.5 | -1.5 | -1.0 | -0.5 |
| task2-band7-some-people-have-decided-to-reduce-the-number-of-tim-018 | task2 | 7.0 | 6.0 | -1.0 | -1.5 | -1.5 | -1.0 | -0.5 |
| task2-band8-it-is-important-for-everyone-including-young-people-020 | task2 | 8.0 | 7.0 | -1.0 | -1.5 | -1.0 | -1.5 | -1.5 |

## Error Taxonomy

1. High-band cap bias.
   - Evidence: every high-band case is under-scored, 0/7 within 0.5.
   - Likely source: prompt says band 8-9 is exceptional, band 6 is typical, score lower when in doubt, and most essays are band 5.5-6.5.

2. Coherence/Cohesion and Grammar are the strongest drag.
   - High-band CC mean signed delta: -1.57.
   - High-band GRA mean signed delta: -1.14.
   - Prompt likely treats any visible cohesion or grammar imperfection as a cap, even when descriptors allow some under/over-use at band 7 and very occasional errors at band 8.

3. Task 1 high-band cases are hit harder than low/mid Task 1 cases.
   - Worst two misses are Task 1 high-band cases.
   - Task 1 prompt still needs key-feature/overview evidence recognized before applying caps.

4. Low/mid guardrail works.
   - Target < 7 MAE is 0.31.
   - All low/mid cases are within 0.5.
   - Any prompt edit should preserve underdeveloped/repetitive/error-dense caps.

## Prompt Hypotheses

1. Replace default-band language with evidence-first scoring.
   - Expected impact: less automatic pull toward 5.5-6.5.
   - Guardrail: keep "do not award higher band unless descriptor evidence exists."

2. Add positive evidence checks for band 7-8.
   - Task 1: clear overview, selected key features, appropriately highlighted details.
   - Task 2: clear position, developed ideas, extended support.
   - Shared: logical progression, flexible vocabulary, controlled complex structures.

3. Make caps conditional on severity and frequency.
   - Grammar <= 6.5 only when errors are frequent/systematic or reduce control.
   - CC <= 6.5 only when progression breaks, paragraphing weak, or cohesion is mechanical.
   - LR <= 6.5 only when range is limited or errors impede precision.

4. Keep low/mid caps explicit.
   - Underdeveloped ideas, repetitive vocabulary, mechanical cohesion, and error-dense grammar remain band 6 or below signals.

5. Keep output contract unchanged.
   - Current run has 0 provider, parse, and schema failures.
   - Structured-output hardening is not the first lever unless future runs regress.

## Phase 3 Recommendation

Do not edit the prompt until Phase 2 adds 10 teacher-scored high-band cases and produces an expanded `--repeat 2` baseline. The audit supports a narrow calibration edit, but the current 7 high-band cases are too small for acceptance.

When unblocked, edit only `SCORING_CALIBRATION_RULES` in `apps/api/src/grading/grading-prompt-builder.ts`.

## Open Questions

- Need 10 additional teacher-scored high-band cases, balanced across Task 1 and Task 2.
