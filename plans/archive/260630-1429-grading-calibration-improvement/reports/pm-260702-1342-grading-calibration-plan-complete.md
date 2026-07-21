# Grading Calibration Plan Complete

Generated: 2026-07-02T13:42:17+07:00

## Summary

Plan completed by user exception plus IELTS teacher approval assumption. Automated score/quote gates still fail and stay visible.

## Final Status

| Area | Status | Evidence |
| --- | --- | --- |
| Phase 1 audit | Complete | `reports/grading-calibration-error-audit.md` |
| Phase 2 dataset/baseline | Complete | `reports/baseline/grading-eval-report.md` |
| Phase 3 prompt candidate | Complete | prompt-only candidate implemented |
| Phase 4 eval gate | Complete | `reports/calibrated-20260702-timeout60/grading-eval-report.md` |
| Phase 5 reliability hardening | Complete | 60s timeout; 60/60 successful rows |
| Phase 6 teacher review | Complete | user-supplied teacher approval assumption |

## Final Decision

`accept-prompt-calibration-by-exception`

## Caveats

| Gate | Result | Status |
| --- | ---: | --- |
| Overall MAE | 0.56 | failed; accepted by exception |
| Within 0.5 | 73.3% | failed; accepted by exception |
| High-band MAE | 0.63 | pass |
| Low/mid MAE | 0.46 | failed; accepted by exception |
| Provider/parse/schema failures | 0.0% | pass |
| Quote alignment | 93.7% | failed; accepted by exception |

## Next

1. Create separate release plan before production rollout.
2. Keep failed automated gates in release notes.
3. No model switch, no live traffic A/B, no public benchmark claim from this plan.

## Open Questions

- None.
