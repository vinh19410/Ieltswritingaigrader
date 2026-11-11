---
title: "Align GRADING_EVAL_MAX_COMPLETION_TOKENS with Production 12000 Budget (Issue #285)"
date: 2026-11-11
summary: "Aligned offline grading eval max_completion_tokens from 8000 to 12000, exported GRADING_MAX_COMPLETION_TOKENS from grading-openai-runtime.ts, added two-sided parity + stamper-literal unit tests, and documented post-merge baseline re-stamping."
---

# Align GRADING_EVAL_MAX_COMPLETION_TOKENS with Production 12000 Budget (Issue #285)

## What happened
Shipped beta fix for Issue #285 on `vinh19410/eval-grading-align-grading_eval_max_completion_t` targeting `develop` (workspace bumped `0.0.68 -> 0.0.69`, workspace unit tests `1608/1608`).
- Raised `GRADING_EVAL_MAX_COMPLETION_TOKENS` from `8000` to `12000` in `apps/api/src/grading-evals/call-grading-model.ts`.
- Exported `GRADING_MAX_COMPLETION_TOKENS = 12000` from dependency-free `apps/api/src/grading/grading-openai-runtime.ts` and wired `GradingService` to consume it.
- Added TDD unit coverage in `call-grading-model.test.ts`, `grading-openai-runtime.test.ts`, and `grading-result-persistence.spec.ts` verifying outbound `max_completion_tokens: 12000`, `generationConfigHash`, stamper regex coupling, and single-match plain integer literal formatting.
- Documented fail-closed baseline/candidate `.jsonl` invalidation and post-merge re-stamping in `docs/deployment-guide.md`.

## Decision
Kept `GRADING_EVAL_MAX_COMPLETION_TOKENS = 12000` as a plain base-10 integer literal in `call-grading-model.ts` (rather than importing `GRADING_MAX_COMPLETION_TOKENS`) because `stamp-writing-framework-baseline.ts` extracts the value from `git show` via `/GRADING_EVAL_MAX_COMPLETION_TOKENS\s*=\s*(\d+)/u`, and guarded against both runtime drift and comment self-shadowing via unit tests.

## Next steps
After merging to `develop`, cut a fresh `12000`-token baseline via `baseline:writing-framework` from updated `origin/develop` before running the next live candidate `eval:writing-framework` gate.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
