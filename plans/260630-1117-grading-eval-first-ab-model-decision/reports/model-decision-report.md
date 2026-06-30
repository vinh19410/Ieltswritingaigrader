# Model Decision Report

Date: 2026-06-30

## Recommendation

`insufficient-data` for any production model switch.

The eval harness is implemented, but no private teacher-scored dataset or real A/B output exists yet. Keep `gpt-4o-mini` as the production default until Phase 4 metrics are available.

## Evidence

| Gate | Current result |
| --- | --- |
| Dataset size | Synthetic 3-case smoke fixture only; private 20-30 case set pending |
| Model comparison | Dry-run matrix only; no provider outputs |
| Score accuracy | Not measured on private gold data |
| Feedback quality | Not blind-reviewed |
| Reliability | Harness can record parse/schema/finish failures; no real matrix yet |
| Latency/cost | Harness can report usage and cost; no real matrix yet |

## Rejected Options

- Switch default model now: rejected because no measured quality, latency, or cost evidence.
- Claim benchmark results from synthetic cases: rejected because sample cases are smoke fixtures only.
- Run live traffic A/B: rejected because this plan is offline-only.

## Next Scope

Populate the private dataset, run the offline matrix, score the output, then revisit this report with real metrics.

## Open Questions

- Candidate model list and cost cap?
- Private dataset owner and scoring source?
- Human blind review available or explicitly skipped?
