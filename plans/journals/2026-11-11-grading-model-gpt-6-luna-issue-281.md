---
title: "Switch OPENAI_MODEL Grading Runtime Defaults & Pricing to gpt-6-luna (Issue #281)"
date: 2026-11-11
summary: "Synchronized grading, vision rewrite, onboarding, file extraction, and eval CLI fallbacks to gpt-6-luna via resolveSharedOpenAiModel, and added $0.10/$0.50 per 1M token pricing while preserving gpt-5.6-luna historical attribution."
---

# Switch OPENAI_MODEL Grading Runtime Defaults & Pricing to gpt-6-luna (Issue #281)

- **Date:** 2026-11-11
- **Issue:** #281
- **Branch:** `feat/grading-model-gpt-6-luna`
- **Mode:** Beta ship (PR to `develop`; stable stage follows via promotion PR `develop` -> `main`)

## Summary
Switched the `OPENAI_MODEL`-backed surfaces in `@writebuddy/api` (`GradingService`, `resolveVisionRuntime`, `OnboardingService`, `FileExtractionService`, `parseGradingEvalArgs`, and `apps/api/.env.example`) to `gpt-6-luna` uniformly, and added `'gpt-6-luna': { input: 0.10, output: 0.50 }` to `MODEL_PRICING` while keeping `'gpt-5.6-luna'` intact for historical `ai_usage_logs`.

## Key Changes & Decisions
- Extracted `resolveSharedOpenAiModel(config)` in `grading-openai-runtime.ts` so `OnboardingService` and `FileExtractionService` share the exact whitespace-trimming fallback behavior used by `GradingService` instead of passing empty strings when `OPENAI_MODEL=""`.
- Retained `'gpt-5.6-luna'` in `MODEL_PRICING` alongside `'gpt-6-luna'` because `/admin` usage stats compute cost dynamically from stored `ai_usage_logs` rows.
- Kept `LEARNING_CONTENT_MODEL` (`deepseek-v4-flash`) and `GPT_IMAGE_2_MODEL` (`gpt-image-2`) untouched. Live smoke call was waived at Gate 2 (no `OPENAI_API_KEY` in local environment); verified end-to-end offline via `pnpm run test:ci`.

## Lessons
`@nestjs/config`'s `configService.get('OPENAI_MODEL', fallback)` only applies `fallback` when the value is `undefined`, not when `.env` defines an empty or whitespace-only `OPENAI_MODEL=`. Routing every `OPENAI_MODEL` consumer through a single trimming helper eliminates empty-model 400s on fresh deployments.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
