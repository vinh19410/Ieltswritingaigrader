# Grading Calibration Live Eval Hung

Generated: 2026-07-02T11:50:11+07:00

## Summary

Phase 4 live eval was approved and attempted with `.env` credentials plus private cases. The run did not finish, produced no JSONL, and was interrupted after more than 33 minutes. No metric decision exists for the 2026-07-02 evidence-first candidate.

Superseded note: a later bounded full run completed at `apps/api/src/grading-evals/output/grading-eval-20260702T1155.jsonl` and the candidate was rejected in `reports/grading-calibration-decision.md`.

## Attempt

| Item | Value |
| --- | --- |
| Command | `pnpm --filter @writebuddy/api eval:grading -- --input src/grading-evals/fixtures/private/cases.json --models gpt-4o-mini --repeat 2` |
| Private cases | Present |
| `.env` files | Present |
| Expected matrix | 30 cases x 1 model x 2 repeats = 60 rows |
| Expected output dir | `apps/api/src/grading-evals/output/` |
| Observed output | No new JSONL |
| Runtime before stop | >33 minutes |
| Stop method | Ctrl-C |
| Exit | 130 |

## Current Evidence

- Process stayed alive with no stdout progress.
- `ps` showed node process sleeping with 0 CPU.
- Output directory still only had 2026-06-30 JSONL files.
- No scoring command was run because no new JSONL existed.

## Impact

- Phase 4 remains `in-progress`.
- `reports/grading-calibration-decision.md` remains the previous 2026-06-30 decision.
- Phase 6 teacher review remains blocked.
- Downstream vocabulary/rewrite plan remains blocked by this plan.

## Recommended Next Step

Diagnose and bound the eval runner before retrying the full private run. Prefer a tiny private smoke or code-level timeout/output-progress fix first, then run the full 60-row eval once the hang cause is understood.

## Open Questions

- Is the hang caused by one OpenAI request not honoring the configured 25s timeout?
- Should the eval runner write rows incrementally so partial provider failures are recoverable?
- Should the next retry use an outer command timeout and explicit `--output` path?
