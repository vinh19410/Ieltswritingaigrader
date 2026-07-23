---
type: tester
date: 2026-07-23
issue: 69
status: done-with-concerns
---

# Tester Report: Issue #69 Writing Framework

## Summary

Post-fix local quality gates: pass, exit 0. API + web: 340/340 tests pass, 0 fail, 0 skipped. Live semantic eval blocked because `OPENAI_API_KEY` unavailable; dry-run only validates fixture/config/run matrix, not semantic quality.

## Environment

| Item | Value |
|---|---|
| Worktree | `/Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-codex-feat-issue-69-writing-framework` |
| Node | `v26.5.0` |
| pnpm | `11.2.2` |
| `OPENAI_API_KEY` | Unset in shell; API/root `.env` not found by eval command |

## Test Results Overview

| Suite | Tests | Passed | Failed | Skipped | Duration | Status |
|---|---:|---:|---:|---:|---:|---|
| API | 229 | 229 | 0 | 0 | 2531.58 ms | PASS |
| Web | 111 | 111 | 0 | 0 | 4346.66 ms | PASS |
| Combined | 340 | 340 | 0 | 0 | 6878.24 ms | PASS |

Expected error/warn logs appeared in negative-path unit tests; runner summary remained 0 failures.

## Quality Gates

| Exact command | Evidence | Exit | Status |
|---|---|---:|---|
| `pnpm --filter @writebuddy/api test` | 229 tests; 229 pass; 0 fail; 0 skipped | 0 | PASS |
| `pnpm --filter @writebuddy/web test` | 111 tests; 111 pass; 0 fail; 0 skipped | 0 | PASS |
| `pnpm --filter @writebuddy/api test:grading-evals` | 41 tests; 41 pass | 0 | PASS |
| `pnpm --filter @writebuddy/api test:grading` | 117 tests; 117 pass | 0 | PASS |
| `pnpm run typecheck` | Turbo 5/5 tasks successful | 0 | PASS |
| `pnpm run check` | Turbo build + typecheck 8/8 tasks successful | 0 | PASS |
| `pnpm run build` | Turbo build 4/4 tasks successful | 0 | PASS |
| `node scripts/validate-api-deploy-workflow.mjs` | `Deploy workflow safety contract passed` | 0 | PASS |
| `git diff --check` | No output; no whitespace errors | 0 | PASS |
| `pnpm --filter @writebuddy/api eval:writing-framework -- --input src/grading-evals/fixtures/writing-framework-cases.json --models gpt-4o-mini --judge-model gpt-5.4-mini --repeat 3 --dry-run` | 16 cases × 1 generation model × 3 repeats = 48 planned runs; independent judge `gpt-5.4-mini` | 0 | PASS |

## Non-blocking Output

- Workspace typecheck/check reported 14 Astro hints, with result `0 errors`, `0 warnings`, `14 hints`.
- Web build emitted Node deprecation warning for `module.register()`; build passed.

## Live Semantic Eval Blocker

- Live semantic eval not executed: `OPENAI_API_KEY` unavailable.
- Eval loader also reported API/root `.env` files not found.
- Live flow uses `baseline:writing-framework` to run the exact clean `develop` worktree into a fresh output, stamp commit/tree/case-set/config/provider provenance, then runs the candidate with the same explicit provider/grading config and `--baseline-runs <baseline.jsonl>`.
- Without key, runner fail-closes with `OPENAI_API_KEY is required unless --dry-run is set`.
- Dry-run does not call provider/judge, does not produce semantic metrics, and does not satisfy the live semantic acceptance gate.
- Issue #69 remains not ready-to-ship under plan phase 4 until live output passes `gate:writing-framework` or receives explicit signed waiver.

## Recommendations

1. Provision approved `OPENAI_API_KEY`; run live eval at repeat 3 with fixed model/config.
2. Run baseline and candidate at repeat 3 with the same explicit provider endpoint, generation model, max attempts and token config; candidate must bind `--baseline-runs` to the fresh stamped baseline JSONL and use an independent `--judge-model`.
3. Run `gate:writing-framework` with candidate and baseline paths; retain output/metrics as rollout evidence.

## Unresolved Questions

- Who will provide/authorize the OpenAI key and paid live semantic run?
