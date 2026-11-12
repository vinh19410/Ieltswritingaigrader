---
phase: 2
title: "Phase 2: Service Constructors Wiring & Constructor Tests (TDD)"
status: todo
priority: P1
effort: "0.6h"
dependencies: [1]
---

# Phase 2: Service Constructors Wiring & Constructor Tests (TDD)

## Goal

Add constructor credential-normalization tests for `GradingService`, `FileExtractionService`, `OnboardingService`, and `Task1VisualInventoryService` (including registering `src/onboarding/*.test.ts` in `apps/api/package.json`), wire all four constructors to `resolveOpenAiCredentials(this.configService)` (with `OFFICIAL_OPENAI_BASE_URL` fallback where `new OpenAI` is called directly), and pass the full workspace CI gate (`pnpm run test:ci`).

<!-- Updated: Validation & Red-Team Session 1 - explicit constructor arities/mocks, hostile process.env.OPENAI_BASE_URL test, model/timeout/maxRetries assertions, and @writebuddy/contracts build prerequisite -->

## Files to Create / Modify

- Modify: `apps/api/package.json`
- Modify: `apps/api/src/grading/grading.service.spec.ts`
- Create: `apps/api/src/grading/file-extraction-constructor-credentials.test.ts`
- Create: `apps/api/src/onboarding/onboarding.service.test.ts`
- Modify: `apps/api/src/writing-questions/task1-visual-inventory.service.test.ts`
- Modify: `apps/api/src/grading/grading.service.ts`
- Modify: `apps/api/src/grading/file-extraction.service.ts`
- Modify: `apps/api/src/onboarding/onboarding.service.ts`
- Modify: `apps/api/src/writing-questions/task1-visual-inventory.service.ts`

## Tasks & Steps

### Task 2.1 — Register `src/onboarding/*.test.ts` in `apps/api/package.json`
- **Goal**: Ensure `pnpm --filter @writebuddy/api test` and `pnpm run test:ci` execute unit tests placed in `apps/api/src/onboarding/*.test.ts`.
- **Target files and symbols**: `apps/api/package.json` (`scripts.test`, line 19).
- **Steps**:
  1. In `apps/api/package.json` line 19 (`"test"` script), insert `src/onboarding/*.test.ts` right after `src/notification/*.test.ts`.
- **Success criteria**: `apps/api/package.json` `"test"` script contains `src/onboarding/*.test.ts` and remains valid JSON.
- **Verify**: `node -e 'const pkg = require("./apps/api/package.json"); if (!pkg.scripts.test.includes("src/onboarding/*.test.ts")) process.exit(1);'` exits 0.

### Task 2.2 — Add failing constructor credential tests for all four services (TDD Red)
- **Goal**: Prove the current bug across all four service constructors (`GradingService`, `FileExtractionService`, `OnboardingService`, `Task1VisualInventoryService`) with deterministic unit tests before editing production constructors.
- **Target files and symbols**:
  - `apps/api/src/grading/grading.service.spec.ts` (`new GradingService(db, config, usageLogger, eventEmitter)` — use a dedicated `createEnvConfig(values)` helper `({ get: (k: string) => values[k] })` so existing `createConfigService()` stays untouched)
  - `apps/api/src/grading/file-extraction-constructor-credentials.test.ts` (`new FileExtractionService(config as never, {} as never)` — 2 positional args after PR #286)
  - `apps/api/src/onboarding/onboarding.service.test.ts` (`new OnboardingService({} as never, config as never, {} as never, {} as never)` — 4 positional args)
  - `apps/api/src/writing-questions/task1-visual-inventory.service.test.ts` (`new Task1VisualInventoryService({ collection: () => ({}) } as never, rawConfig as never, { logUsageAsync: async () => undefined } as never)` — 3 positional args; use a bare `rawConfig(values)` helper without `testConfig`'s default `OPENAI_API_KEY: 'test-key'`)
- **Steps**:
  1. In each of the four test files, add a constructor `describe` block covering:
     - missing (`undefined`), empty (`''`), or whitespace-only (`'   '`) `OPENAI_API_KEY` throws `/OPENAI_API_KEY environment variable is required/` at construction time;
     - padded `OPENAI_API_KEY` (`'  sk-test-key  '`) trims `service['openai'].apiKey` to `'sk-test-key'`;
     - unset (`undefined`), empty (`''`), and whitespace-only (`'   '`) `OPENAI_BASE_URL` in `ConfigService` resolve `service['openai'].baseURL` to `'https://api.openai.com/v1'` **even when `process.env.OPENAI_BASE_URL` is temporarily set to `'https://ambient-proxy.example.com/v1'`** (saved and restored in `try/finally`);
     - padded `OPENAI_BASE_URL` (`'  https://gateway.example.com/v1  '`) trims `service['openai'].baseURL` to `'https://gateway.example.com/v1'`.
  2. Also assert client options and model fields remain intact:
     - `GradingService`: `service['openai'].timeout === 120_000` and `service['openai'].maxRetries === 1`;
     - `FileExtractionService`: `service['model'] === 'gpt-6-luna'` (default) and trimmed `OPENAI_MODEL`, `service['openai'].timeout === 13_000`, `service['openai'].maxRetries === 2`;
     - `OnboardingService`: `service['model'] === 'gpt-6-luna'` (default) and trimmed `OPENAI_MODEL`, `service['openai'].timeout === 25_000`, `service['openai'].maxRetries === 2`;
     - `Task1VisualInventoryService`: `service['model'] === 'gpt-6-luna'` (default) and trimmed `OPENAI_MODEL_TASK1`, `service['openai'].timeout === 120_000`, `service['openai'].maxRetries === 1`.
- **Success criteria**: All four test files compile and exit non-zero against unpatched constructors (missing/`''` key regression checks pass, while whitespace `'   '` key, padded key, whitespace `'   '` baseURL, padded baseURL, and hostile `process.env.OPENAI_BASE_URL` isolation assertions fail in Red).
- **Verify**: `pnpm --filter @writebuddy/contracts build && pnpm --filter @writebuddy/api exec node --import tsx --test src/grading/grading.service.spec.ts src/grading/file-extraction-constructor-credentials.test.ts src/onboarding/onboarding.service.test.ts src/writing-questions/task1-visual-inventory.service.test.ts` exits non-zero with assertion failures across all four constructor suites (a 0 exit code at this step is a failure).

### Task 2.3 — Wire `resolveOpenAiCredentials` into the four service constructors (TDD Green)
- **Goal**: Replace raw `OPENAI_API_KEY` / `OPENAI_BASE_URL` `configService.get` lookups in all four constructors with `resolveOpenAiCredentials(this.configService)` and explicit `OFFICIAL_OPENAI_BASE_URL` fallback where `new OpenAI` is called directly.
- **Target files and symbols**:
  - `apps/api/src/grading/grading.service.ts` (`GradingService.constructor`, lines 54-61)
  - `apps/api/src/grading/file-extraction.service.ts` (`FileExtractionService.constructor`, lines 38-47)
  - `apps/api/src/onboarding/onboarding.service.ts` (`OnboardingService.constructor`, lines 23-31)
  - `apps/api/src/writing-questions/task1-visual-inventory.service.ts` (`Task1VisualInventoryService.constructor`, lines 58-68)
- **Steps**:
  1. In `apps/api/src/grading/grading.service.ts`, import `resolveOpenAiCredentials` from `./grading-openai-runtime` and replace lines 55-60 with `const { apiKey, baseURL } = resolveOpenAiCredentials(this.configService); this.openai = createGradingOpenAiClient({ apiKey, baseURL });`.
  2. In `apps/api/src/grading/file-extraction.service.ts`, import `OFFICIAL_OPENAI_BASE_URL` and `resolveOpenAiCredentials` alongside `resolveSharedOpenAiModel` from `./grading-openai-runtime`, and replace lines 39-46 with `const { apiKey, baseURL } = resolveOpenAiCredentials(this.configService); this.model = resolveSharedOpenAiModel(this.configService); this.openai = new OpenAI({ apiKey, baseURL: baseURL ?? OFFICIAL_OPENAI_BASE_URL, timeout: 13_000 });`.
  3. In `apps/api/src/onboarding/onboarding.service.ts`, import `OFFICIAL_OPENAI_BASE_URL` and `resolveOpenAiCredentials` alongside `resolveSharedOpenAiModel` from `../grading/grading-openai-runtime`, and replace lines 24-30 with `const { apiKey, baseURL } = resolveOpenAiCredentials(this.configService); this.model = resolveSharedOpenAiModel(this.configService); this.openai = new OpenAI({ apiKey, baseURL: baseURL ?? OFFICIAL_OPENAI_BASE_URL, timeout: 25_000 });`.
  4. In `apps/api/src/writing-questions/task1-visual-inventory.service.ts`, import `resolveOpenAiCredentials` alongside `createGradingOpenAiClient` and `resolveModelForTask` from `../grading/grading-openai-runtime` (matching semicolonless file style) and replace lines 59-66 with `const { apiKey, baseURL } = resolveOpenAiCredentials(this.configService)` followed by `this.openai = createGradingOpenAiClient({ apiKey, baseURL })` while keeping `this.model = resolveModelForTask('task1', this.configService)` on the next line.
- **Success criteria**: All runtime helper and service constructor test suites pass with zero failures.
- **Verify**: `pnpm --filter @writebuddy/contracts build && pnpm --filter @writebuddy/api exec node --import tsx --test src/grading/grading-openai-runtime.test.ts src/grading/grading.service.spec.ts src/grading/file-extraction-constructor-credentials.test.ts src/onboarding/onboarding.service.test.ts src/writing-questions/task1-visual-inventory.service.test.ts` exits 0 and prints `fail 0`.

### Task 2.4 — Run full workspace test, deploy-workflow, build, and typecheck gate
- **Goal**: Confirm zero regressions across all workspaces (`@writebuddy/contracts`, `@writebuddy/api`, `@writebuddy/web`, `@writebuddy/blog`, deploy workflow validator).
- **Target files and symbols**: Workspace verification only (no file edits).
- **Steps**:
  1. Run `pnpm run test:ci` from the repository root.
- **Success criteria**: `pnpm test` (including `src/onboarding/*.test.ts` and `src/grading/file-extraction-constructor-credentials.test.ts`), `pnpm run test:deploy-workflow`, and `pnpm run check` (`build` + `typecheck`) all exit 0.
- **Verify**: `pnpm run test:ci` exits 0.

## Todo

- [x] Task 2.1: Add `src/onboarding/*.test.ts` to `apps/api/package.json` `"test"` script
- [x] Task 2.2: Add failing constructor tests for `GradingService`, `FileExtractionService`, `OnboardingService`, and `Task1VisualInventoryService`
- [x] Task 2.3: Wire `resolveOpenAiCredentials` into all four service constructors and verify green tests
- [x] Task 2.4: Pass full `pnpm run test:ci` regression gate

## Verification

- `pnpm --filter @writebuddy/contracts build && pnpm --filter @writebuddy/api exec node --import tsx --test src/grading/grading-openai-runtime.test.ts src/grading/grading.service.spec.ts src/grading/file-extraction-constructor-credentials.test.ts src/onboarding/onboarding.service.test.ts src/writing-questions/task1-visual-inventory.service.test.ts` exits 0 (`fail 0`).
- `pnpm run test:ci` exits 0.

## Failure Protocol
If any Verify step does not meet its stated pass condition, STOP this phase.
Do not improvise a fix, retry blindly, or reason around the failure.
Spawn the `kongming` subagent for next-step counsel and pass:
- the phase and task id,
- what you attempted (the steps you ran),
- the exact command and its full output,
- the pass condition it failed to meet.
Apply kongming's guidance, then re-run the Verify step.
If `kongming` cannot be spawned in this environment, STOP and report the same
failure evidence to the user. Never continue by self-reasoning.
