# Grading Eval Progress

Date: 2026-06-30

## Status

| Phase | Status | Notes |
| --- | --- | --- |
| 1. Gold eval dataset | Completed | Safe schema, sample fixture, ignored private path, redaction README |
| 2. Offline runner | Completed | `eval:grading` dry-run and provider path implemented |
| 3. Metrics and reports | Completed | Score/reliability/evidence/latency/cost metrics and report writers |
| 4. A/B experiments | In Progress | Blocked on private dataset, candidate list, cost cap, API run |
| 5. Model decision | Pending | Interim `insufficient-data`; no production switch |

## Completed

- [x] Added private-safe eval schemas and sample synthetic cases.
- [x] Added offline grading runner reusing `buildGradingPrompt`.
- [x] Added JSONL output reader/writer for raw ignored outputs.
- [x] Added metric helpers and scrubbed Markdown/CSV/JSON reports.
- [x] Added strict cost behavior for unknown model pricing.
- [x] Added `eval:grading`, `score:grading-eval`, and `test:grading-evals` scripts.

## Verification

| Command | Result |
| --- | --- |
| `pnpm --filter @writebuddy/api test:grading-evals` | Pass, 14/14 |
| `pnpm --filter @writebuddy/api typecheck` | Pass |
| `pnpm --filter @writebuddy/api build` | Pass |
| `pnpm --filter @writebuddy/api eval:grading -- --input src/grading-evals/fixtures/sample-cases.json --models gpt-4o-mini,gpt-5.4-mini --dry-run` | Pass |
| `pnpm --filter @writebuddy/api score:grading-eval -- --input src/grading-evals/fixtures/sample-cases.json --runs /tmp/writebuddy-grading-eval-smoke.jsonl --report-dir /tmp/writebuddy-grading-eval-report` | Pass |

## Review

- Tester: DONE, no blockers.
- Code reviewer: first pass 8/10 with eval-evidence concerns; all addressed.
- Focused code reviewer: 92/100; remaining low command-recording nit fixed after review.
- Docs manager: DONE, docs synced; only pre-existing config-key warnings noted.

## Blockers

- Need 20-30 sanitized teacher-scored private essays.
- Need final candidate model list and cost ceiling.
- Need OpenAI API key in local env to run real smoke/full matrix.
- Need human blind review decision for 5-10 paired outputs.

## Next Steps

1. Add private cases under `apps/api/src/grading-evals/fixtures/private/`.
2. Run dry-run, then 3-case real smoke matrix.
3. Run full matrix and score JSONL output into this plan's reports folder.
4. Use generated metrics to complete final model decision report.

## Open Questions

- Which candidate model(s) should be compared with `gpt-4o-mini`?
- What per-request cost ceiling should block a switch?
- Who can blind-rank sampled feedback quality?
