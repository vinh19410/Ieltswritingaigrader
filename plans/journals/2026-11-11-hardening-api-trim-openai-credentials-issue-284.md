---
title: "Trim OPENAI_API_KEY and Normalize Blank OPENAI_BASE_URL in API Service Constructors (Issue #284)"
date: 2026-11-11
summary: "Extracted shared resolveOpenAiCredentials helper in grading-openai-runtime.ts, wired GradingService, FileExtractionService, OnboardingService, and Task1VisualInventoryService constructors, sealed OpenAI SDK ambient process.env.OPENAI_BASE_URL fallback, and added src/onboarding/*.test.ts to @writebuddy/api test script."
---

# Trim OPENAI_API_KEY and Normalize Blank OPENAI_BASE_URL in API Service Constructors (Issue #284)

- **Date:** 2026-11-11
- **Issue:** #284
- **Branch:** `vinh19410/hardening-api-trim-openai_api_key-and-normalize`
- **Mode:** Beta ship (PR to `develop`; `--ship --beta --advice`)

## Summary
Extracted `resolveOpenAiCredentials(config)` in `apps/api/src/grading/grading-openai-runtime.ts` to trim `OPENAI_API_KEY` (failing closed at NestJS boot when unset, empty, or whitespace-only) and normalize blank `OPENAI_BASE_URL` to `undefined`, then wired `GradingService`, `FileExtractionService`, `OnboardingService`, and `Task1VisualInventoryService` constructors to use it while preserving all existing model fallbacks, timeouts, and retry budgets.

## Key Changes & Decisions
- Shared an internal `resolveRequiredOpenAiApiKey(config)` between `resolveOpenAiCredentials` and `resolveVisionRuntime` so `resolveVisionRuntime` remains strictly isolated from reading `OPENAI_BASE_URL`.
- Coalesced `baseURL ?? OFFICIAL_OPENAI_BASE_URL` (and `options.baseURL?.trim() || OFFICIAL_OPENAI_BASE_URL` inside `createGradingOpenAiClient`) when instantiating `OpenAI`, preventing `openai@5.8.0`'s default parameter (`baseURL = readEnv('OPENAI_BASE_URL')`) from bypassing `ConfigService` via ambient `process.env.OPENAI_BASE_URL` when `ConfigService` sets `OPENAI_BASE_URL` to `undefined`, `''`, or `'   '`.
- Added `src/onboarding/*.test.ts` to `apps/api/package.json` `"test"` script so `OnboardingService` constructor tests run in `pnpm test` / `pnpm run test:ci`, and placed `FileExtractionService` constructor credential tests in `file-extraction-constructor-credentials.test.ts` alongside PR #286's `file-extraction.service.test.ts`.

## Lessons
1. In `openai@5.8.0`, passing `{ baseURL: undefined }` triggers ES default-parameter destructuring (`readEnv('OPENAI_BASE_URL')`) on `process.env`, bypassing `ConfigService` overrides; passing `OFFICIAL_OPENAI_BASE_URL` (`'https://api.openai.com/v1'`) explicitly preserves `#baseURLOverridden() === false` while sealing the `process.env` bypass.
2. `tsx` resolves `tsconfig.json` (`experimentalDecorators: true`) from process CWD rather than the target file's directory, so standalone NestJS service test runs from monorepo root should execute via `pnpm --filter @writebuddy/api exec node --import tsx --test src/...`.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
