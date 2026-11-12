---
title: "Plan Issue #285: Align GRADING_EVAL_MAX_COMPLETION_TOKENS to 12000"
date: 2026-11-11
summary: "Validated and red-teamed 2-phase TDD handover plan for aligning offline grading eval max_completion_tokens (8000 -> 12000) with production GradingService and guarding stamper literal provenance."
---

# Plan Issue #285: Align GRADING_EVAL_MAX_COMPLETION_TOKENS to 12000

## What happened
Created, red-teamed (2 hostile reviewers: Security Adversary + Assumption Destroyer), and validated `plans/261111-1330-align-grading-eval-max-completion-tokens/plan.md` under `--tdd --advice` for Issue #285.

## Decision
- Export `GRADING_MAX_COMPLETION_TOKENS = 12000` from dependency-free `apps/api/src/grading/grading-openai-runtime.ts` and verify outbound `GradingService.gradeEssay` requests in `grading-result-persistence.spec.ts`.
- Keep `GRADING_EVAL_MAX_COMPLETION_TOKENS = 12000` as the sole plain base-10 integer literal match in `apps/api/src/grading-evals/call-grading-model.ts` so `stamp-writing-framework-baseline.ts` (`readSourceMaxCompletionTokens`) never breaks or self-shadows on preceding comments.
- Document post-merge `baseline:writing-framework` + distinct-commit candidate `eval:writing-framework` re-stamping in `docs/deployment-guide.md`.

## Next steps
Update Issue #285 with the pipeline tracking comment + `ready to cook` label, transition to `in progress`, and execute Phase 1 and Phase 2 via `/ak-fix --auto --advice`.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
