---
title: "Trim OPENAI_API_KEY and normalize blank OPENAI_BASE_URL in API service constructors"
description: "Extract shared resolveOpenAiCredentials helper in grading-openai-runtime.ts and wire GradingService, FileExtractionService, OnboardingService, and Task1VisualInventoryService constructors with TDD coverage."
status: completed
priority: P2
effort: 1h
issue: 284
branch: vinh19410/hardening-api-trim-openai_api_key-and-normalize
tags: [bugfix, api, grading, onboarding, config]
blockedBy: []
blocks: []
created: 2026-11-11
---

# Trim OPENAI_API_KEY and normalize blank OPENAI_BASE_URL in API service constructors

## Overview

Extract a shared `resolveOpenAiCredentials(config)` helper in `apps/api/src/grading/grading-openai-runtime.ts` that trims `OPENAI_API_KEY` (failing closed at NestJS boot when unset, empty, or whitespace-only) and normalizes `OPENAI_BASE_URL` via `.trim() || undefined`, then wire the four NestJS service constructors that read `ConfigService` `OPENAI_API_KEY` and `OPENAI_BASE_URL` without trimming or blank normalization (`GradingService`, `FileExtractionService`, `OnboardingService`, and `Task1VisualInventoryService`) to use it. When `baseURL` is `undefined`, client construction coalesces `baseURL ?? OFFICIAL_OPENAI_BASE_URL` so `OpenAI` never falls back past `ConfigService` to ambient `process.env.OPENAI_BASE_URL`. This plan is handover-ready under `--advice`: every phase carries step-by-step tasks with mechanical verification and an embedded `Failure Protocol`.

## Outcome / Constraints / Non-goals

- **Outcome**:
  - `resolveOpenAiCredentials(config)` in `apps/api/src/grading/grading-openai-runtime.ts` trims `OPENAI_API_KEY`, throws `'OPENAI_API_KEY environment variable is required'` when missing or whitespace-only, and returns `baseURL` trimmed or `undefined` when unset/empty/whitespace.
  - `createGradingOpenAiClient` and the `new OpenAI(...)` calls in `FileExtractionService` and `OnboardingService` pass `baseURL: baseURL ?? OFFICIAL_OPENAI_BASE_URL` (or `options.baseURL?.trim() || OFFICIAL_OPENAI_BASE_URL`) so unset/blank `ConfigService` values always target `'https://api.openai.com/v1'` even if ambient `process.env.OPENAI_BASE_URL` is set.
  - `GradingService`, `FileExtractionService`, `OnboardingService`, and `Task1VisualInventoryService` constructors delegate credential lookup to `resolveOpenAiCredentials(this.configService)` without changing timeouts (`120_000`, `13_000`, `25_000`, `120_000`), retry counts (`1`, `2`, `2`, `1`), or model resolution.
  - Unit tests cover `resolveOpenAiCredentials` and all four service constructors (`grading.service.spec.ts`, `file-extraction-constructor-credentials.test.ts`, `onboarding.service.test.ts`, `task1-visual-inventory.service.test.ts`), and `apps/api/package.json` includes `src/onboarding/*.test.ts` in `"test"`.
  - `pnpm run test:ci` passes with zero errors.
- **Constraints**:
  - Preserve exact boot error message `'OPENAI_API_KEY environment variable is required'`.
  - Keep `GradingModelConfigReader` minimal (`get<T = string>(key: string): T | undefined`) so lightweight test config mocks remain compatible.
  - Keep `resolveVisionRuntime` strictly isolated from reading `OPENAI_BASE_URL` (share internal `resolveRequiredOpenAiApiKey(config)` rather than calling `resolveOpenAiCredentials(config)` inside `resolveVisionRuntime`).
  - Build `@writebuddy/contracts` (`pnpm --filter @writebuddy/contracts build`) before running standalone `tsc --noEmit` or `node --import tsx --test` on files importing `@writebuddy/contracts`.
  - Never commit `.env*` or secrets; never force-push; no plan/phase/finding IDs in code comments, test names, or commit messages.
- **Non-goals**:
  - Do not modify CLI/eval scripts (`apps/api/src/grading-evals/run-grading-eval.ts`, `apps/api/src/grading-evals/stamp-writing-framework-baseline.ts`, `apps/api/src/scripts/seed-vocabulary-cache.ts`).
  - Do not change `resolveVisionRuntime`'s `OPENAI_VISION_BASE_URL || OFFICIAL_OPENAI_BASE_URL` host rule, `resolveLearningContentRuntime`, `AdminWritingQuestionsService` / `createGptImage2OpenAiClient` (intentionally lazy-init from `process.env`), or `OPENAI_MODEL` resolution.
  - Do not add custom URL scheme/parse validation, custom `OPENAI_API_KEY` regex validation, or new environment variables.

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | Shared `resolveOpenAiCredentials` helper in `grading-openai-runtime.ts` with unit tests | P1 |
| 2 | Wire four API service constructors + constructor unit tests + `package.json` test glob | P1 |

## Phases

| # | Phase | Status |
|---|-------|--------|
| 1 | [Phase 1: Shared OpenAI Credentials Helper (TDD)](./phase-01-openai-credentials-helper.md) | Completed |
| 2 | [Phase 2: Service Constructors Wiring & Constructor Tests (TDD)](./phase-02-service-constructors-and-tests.md) | Completed |

## Success Criteria

- [x] `resolveOpenAiCredentials` trims `OPENAI_API_KEY`, throws `'OPENAI_API_KEY environment variable is required'` when unset/empty/whitespace, and normalizes unset/empty/whitespace `OPENAI_BASE_URL` to `undefined` while trimming non-empty URLs.
- [x] `GradingService`, `FileExtractionService`, `OnboardingService`, and `Task1VisualInventoryService` constructors reject whitespace-only `OPENAI_API_KEY` at boot, trim padded `OPENAI_API_KEY` and `OPENAI_BASE_URL`, preserve `model` / `timeout` / `maxRetries`, and resolve unset/empty/whitespace `OPENAI_BASE_URL` to `'https://api.openai.com/v1'` even when ambient `process.env.OPENAI_BASE_URL` points elsewhere.
- [x] `apps/api/package.json` `"test"` script executes `src/onboarding/*.test.ts`.
- [x] `pnpm run test:ci` exits 0 (`pnpm test`, `pnpm run test:deploy-workflow`, `pnpm run check`).

## Red Team Review

### Session — 2026-11-11
**Findings:** 11 deduplicated across Security Adversary + Assumption Destroyer (5 accepted, 6 rejected)
**Severity breakdown:** 2 Critical, 5 High, 4 Medium

| # | Finding | Severity | Disposition | Applied To |
|---|---------|----------|-------------|------------|
| 1 | Unbuilt `@writebuddy/contracts` breaks standalone `typecheck` and `node --import tsx --test` in clean worktrees (`packages/contracts/package.json:6-13`, `apps/api/package.json:18-19`) | Critical | Accept | `plan.md`, Phase 1, Phase 2 |
| 2 | Passing `baseURL: undefined` to `new OpenAI` triggers SDK `readEnv('OPENAI_BASE_URL')` bypass of `ConfigService` (`apps/api/node_modules/openai/client.js:66,98,520`) | Critical | Accept | `plan.md`, Phase 1, Phase 2 |
| 3 | Constructor tests for `FileExtractionService` and `OnboardingService` did not assert `this.model` or `maxRetries` while `strictPropertyInitialization` is off (`apps/api/tsconfig.json:2-23`) | High | Accept | Phase 2 |
| 4 | `--advice` handover Task 2.2 omitted constructor arities, existing mock helper traps (`testConfig` / `createConfigService`), and exact Red vs regression assertions (`task1-visual-inventory.service.test.ts:12-18`, `grading.service.spec.ts:834-840`) | Medium | Accept | Phase 2 |
| 5 | Calling `resolveOpenAiCredentials` inside `resolveVisionRuntime` performs an unnecessary `OPENAI_BASE_URL` lookup (`grading-openai-runtime.ts:56-65`) | Medium | Accept | `plan.md`, Phase 1 |
| 6 | Clarify `plan.md` Overview wording so lazy-init `AdminWritingQuestionsService` (`remove-watermark-via-gpt-image-2.ts:62-67`) is accurately distinguished; keep lazy-init untouched per `docs/project-changelog.md:164` | High | Reject (code) / Clarified prose | `plan.md` |
| 7 | Add custom regex validation on `OPENAI_API_KEY` internal characters | High | Reject (out of #284 scope; matches `resolveVisionRuntime` / `resolveLearningContentRuntime`) | None |
| 8 | Import `isOfficialDeepSeekHost` into `grading-openai-runtime.ts` | High | Reject (out of #284 scope; DeepSeek guard belongs to `LEARNING_CONTENT_MODEL` surface) | None |
| 9 | Add custom `new URL()` / HTTPS scheme validation on `OPENAI_BASE_URL` | High | Reject (out of #284 scope; risks breaking local HTTP dev/test gateways) | None |
| 10 | Hardcode `organization: null, project: null, logLevel: 'warn'` on `new OpenAI` | Medium | Reject (unrequested behavioral override of standard OpenAI SDK env vars) | None |
| 11 | Empty-string `OPENAI_BASE_URL: ''` Red expectation clarification + hostile `process.env.OPENAI_BASE_URL` test | Medium | Accept (merged into #2 & #4) | Phase 2 |

### Whole-Plan Consistency Sweep
- Files reread: `plan.md`, `phase-01-openai-credentials-helper.md`, `phase-02-service-constructors-and-tests.md`
- Decision deltas checked: 5 (`@writebuddy/contracts` build prerequisite, `OFFICIAL_OPENAI_BASE_URL` client coalescing, `resolveRequiredOpenAiApiKey` isolation for `resolveVisionRuntime`, `model`/`timeout`/`maxRetries` assertions, explicit constructor arities & hostile `process.env.OPENAI_BASE_URL` test)
- Reconciled stale references: 5
- Unresolved contradictions: 0

## Validation Log

### Session 1 — 2026-11-11

#### Verification Results
- **Tier:** Light (2 phases; 15 claims checked per reviewer, all failed claims resolved in plan revision)
- **Claims checked:** 15
- **Verified:** 15 | **Failed:** 0 (4 initial findings reconciled above) | **Unverified:** 0

#### Confirmed Decisions
- `resolveOpenAiCredentials(config)` returns `{ apiKey: string; baseURL: string | undefined }` (`undefined` when blank, matching Issue #284 and `resolveLearningContentRuntime`), while `createGradingOpenAiClient` and the `new OpenAI(...)` calls in `FileExtractionService` and `OnboardingService` coalesce `baseURL ?? OFFICIAL_OPENAI_BASE_URL` so `ConfigService` is never bypassed by `process.env.OPENAI_BASE_URL`.
- `resolveVisionRuntime(config)` shares internal `resolveRequiredOpenAiApiKey(config)` so it never reads `OPENAI_BASE_URL`.
- CLI/eval scripts (`run-grading-eval.ts`, `stamp-writing-framework-baseline.ts`, `seed-vocabulary-cache.ts`) and lazy-init `AdminWritingQuestionsService` remain out of scope per Issue #284.
- `tsx` resolves `tsconfig.json` (`experimentalDecorators: true`) from CWD, so standalone `node --import tsx --test` invocations run via `pnpm --filter @writebuddy/api exec node --import tsx --test src/...`.

### Whole-Plan Consistency Sweep
- Files reread: `plan.md`, `phase-01-openai-credentials-helper.md`, `phase-02-service-constructors-and-tests.md`
- Decision deltas checked: 5
- Reconciled stale references: 0 remaining
- Unresolved contradictions: 0

<!-- slug: hardening-api-trim-openai-credentials -->