---
title: "Integer Criterion Band Eval Impact"
date: 2026-07-13
issue: 23
---

# Integer Criterion Band Eval Impact

## Summary

- Private grading eval completed: 30 cases, one model, one repeat.
- Generated output contract: criterion bands must be integer `4..9`; overall is backend-derived to nearest `0.5`.
- Result: 29 successful rows, 1 schema failure, 0 provider failures, 0 parse failures.
- Raw JSONL and detailed private reports remain in ignored local output only. They are not committed or posted to GitHub.

## Candidate Metrics

| Metric | Issue #23 candidate |
|---|---:|
| Requests | 30 |
| Successful rows | 29 |
| Overall MAE | 0.72 |
| Within 0.5 | 51.7% |
| Provider failure | 0.0% |
| Parse failure | 0.0% |
| Schema failure | 3.3% |
| p95 latency | 102,213 ms |
| Average cost/request | $0.0019 |

The schema failure was missing required feedback arrays in one criterion. No successful row contained a half-band generated criterion because generated validation rejects it.

## Comparison With Accepted Timeout-60 Calibration

The prior 2026-07-02 calibration used 60 requests (30 cases x 2 repeats), so comparison is directional rather than perfectly matched.

| Metric | Prior accepted-by-exception | Issue #23 candidate | Delta |
|---|---:|---:|---:|
| Overall MAE | 0.56 | 0.72 | +0.16 worse |
| Within 0.5 | 73.3% | 51.7% | -21.6 pp |
| Schema failure | 0.0% | 3.3% | +3.3 pp |
| p95 latency | 45,592 ms | 102,213 ms | +56,621 ms |

## Decision

- Contract implementation may proceed to PR review: integer criteria, derived overall, and legacy replay are verified locally.
- Production release remains blocked on IELTS teacher or product review because score calibration regressed versus the prior accepted-by-exception run.
- Do not relax schema or round invalid generated criteria to improve pass rate.

## Reproduction

- Focused tests: `pnpm --filter @writebuddy/api test:grading`
- Eval tests: `pnpm --filter @writebuddy/contracts build && pnpm --filter @writebuddy/api test:grading-evals`
- Live run used the existing ignored private fixture, `gpt-4o-mini`, concurrency 2, max attempts 2, and the shared 60-second timeout.

## Unresolved Questions

None for implementation. Teacher/product release review remains required by issue #23.
