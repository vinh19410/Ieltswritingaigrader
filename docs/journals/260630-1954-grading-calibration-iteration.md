---
date: 2026-06-30
topic: grading-calibration-iteration
---

# Grading Calibration Iteration

## Context

Executed the grading calibration plan against the expanded 30-case private eval set using `gpt-4o-mini --repeat 2`.

## What Happened

- Replaced the low/mid prior with evidence-first prompt candidates.
- Tried strict structured-output hardening and one-example error output constraints.
- Added eval timeout parity with production grading: 13,000 ms.
- Preserved failed candidate reports instead of overwriting the audit trail.
- Reverted active grading prompt/runtime candidate after quote-alignment gate failure.

## Decision

Latest production-timeout-aligned candidate improved score metrics but failed quote alignment:

| Metric | Final attempt |
| --- | ---: |
| Overall MAE | 0.38 |
| Within 0.5 | 91.7% |
| High-band MAE | 0.44 |
| Low/mid MAE | 0.31 |
| Quote alignment | 90.8% |

Outcome: `iterate-prompt`. Do not move to teacher review yet.

## Reflection

The scoring calibration direction works, but exact quote fidelity is fragile. Hardening output shape reduced some failure modes, but did not reliably force extractive quotes. Next iteration should treat error examples as the core design problem, not a minor prompt wording detail.

## Next

- Choose prompt-only vs output-contract iteration.
- Keep eval timeout aligned with production.
- Require quote alignment >= 95% before teacher review.

## Open Questions

- Should product feedback allow fewer/no error examples when exact extraction is uncertain?
