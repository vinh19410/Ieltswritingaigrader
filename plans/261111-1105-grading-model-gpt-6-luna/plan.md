---
title: "Switch OPENAI_MODEL grading runtime defaults and pricing to gpt-6-luna"
description: "Synchronize grading, vision rewrite, onboarding, file extraction, eval CLI fallbacks, .env.example, and AI usage cost pricing to gpt-6-luna."
status: in_progress
priority: P2
effort: 0.5h
issue: 281
branch: feat/grading-model-gpt-6-luna
tags: [api, grading, ai-usage, config]
blockedBy: []
blocks: []
created: 2026-11-11
---

# Switch OPENAI_MODEL grading runtime defaults and pricing to gpt-6-luna

## Overview

Switch the `OPENAI_MODEL`-backed surfaces in `@writebuddy/api` from the split `gpt-5.6-luna` / `gpt-4o-mini` defaults to `gpt-6-luna` uniformly, and register `gpt-6-luna` token pricing (`$0.10`/1M input, `$0.50`/1M output) in `MODEL_PRICING` while preserving `gpt-5.6-luna` for historical `ai_usage_logs`.

## Outcome / Constraints / Non-goals

- **Outcome**:
  - `GRADING_DEFAULT_MODEL` and `VISION_DEFAULT_MODEL` in `apps/api/src/grading/grading-openai-runtime.ts` both equal `'gpt-6-luna'`.
  - `OnboardingService`, `FileExtractionService`, and `parseGradingEvalArgs` resolve unset/blank `OPENAI_MODEL` to `GRADING_DEFAULT_MODEL` (`'gpt-6-luna'`) via shared helper `resolveSharedOpenAiModel`.
  - `apps/api/.env.example` sets `OPENAI_MODEL=gpt-6-luna` and `# OPENAI_MODEL_TASK1=gpt-6-luna`.
  - `MODEL_PRICING` includes `'gpt-6-luna': { input: 0.10, output: 0.50 }` while keeping `'gpt-5.6-luna': { input: 0.20, output: 1.20 }`.
  - `pnpm run test:ci` passes with 0 errors and the beta PR merges cleanly into `develop`.
- **Constraints**:
  - Do not pass `temperature` or hardcode `reasoning_effort`; keep current `max_completion_tokens` budgets.
  - Never commit `.env*` or secrets; never force-push.
  - Note: Live API smoke test against `gpt-6-luna` was explicitly waived by the user at Gate 2 because no `OPENAI_API_KEY` is present in this environment.
- **Non-goals**:
  - Do not modify `LEARNING_CONTENT_MODEL` (`deepseek-v4-flash` for guide, collocations, sample essay, and text rewrites) or `GPT_IMAGE_2_MODEL` (`gpt-image-2`).
  - Do not remove legacy models from `MODEL_PRICING` or mutate MongoDB records.
  - Do not merge `develop` into `main` or modify production VPS `/opt/writebuddy/.env` in this beta run.

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Runtime defaults, fallbacks, and .env.example](./phase-01-runtime-and-fallbacks.md) | In Progress |
| 2 | [Model pricing, release metadata, and beta ship](./phase-02-model-pricing-and-ship.md) | In Progress |

## Acceptance Criteria

1. `GRADING_DEFAULT_MODEL === 'gpt-6-luna'` and `VISION_DEFAULT_MODEL === 'gpt-6-luna'`; `OnboardingService`, `FileExtractionService`, and `parseGradingEvalArgs` fall back to `'gpt-6-luna'` when `OPENAI_MODEL` is unset or whitespace; `apps/api/.env.example` sets `OPENAI_MODEL=gpt-6-luna`.
2. `computeCost('gpt-6-luna', 1_000_000, 1_000_000) === 0.6` and `computeCost('gpt-5.6-luna', 1_000_000, 1_000_000) === 1.4`.
3. `pnpm run test:ci` passes (`pnpm test`, `pnpm run test:deploy-workflow`, `pnpm run check`).
4. Beta PR to `develop` passes isolated review, merges cleanly, updates Issue #281 to `shipped`, and leaves zero temporary worktrees or processes.
