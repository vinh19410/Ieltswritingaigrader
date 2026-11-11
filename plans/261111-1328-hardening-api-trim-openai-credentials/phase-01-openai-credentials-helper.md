---
phase: 1
title: "Phase 1: Shared OpenAI Credentials Helper (TDD)"
status: todo
priority: P1
effort: "0.4h"
dependencies: []
---

# Phase 1: Shared OpenAI Credentials Helper (TDD)

## Goal

Introduce and unit-test `resolveOpenAiCredentials(config)` (and `OpenAiCredentials` type) plus `OFFICIAL_OPENAI_BASE_URL` fallback coalescing in `createGradingOpenAiClient` inside `apps/api/src/grading/grading-openai-runtime.ts` using strict red-green TDD, while keeping `resolveVisionRuntime` strictly isolated from reading `OPENAI_BASE_URL`.

<!-- Updated: Validation & Red-Team Session 1 - keep resolveVisionRuntime isolated from OPENAI_BASE_URL, coalesce OFFICIAL_OPENAI_BASE_URL in createGradingOpenAiClient, and build @writebuddy/contracts before standalone typecheck -->

## Files to Create / Modify

- Modify: `apps/api/src/grading/grading-openai-runtime.test.ts`
- Modify: `apps/api/src/grading/grading-openai-runtime.ts`

## Tasks & Steps

### Task 1.1 — Write failing unit tests for `resolveOpenAiCredentials` and `createGradingOpenAiClient` (TDD Red)
- **Goal**: Establish unit tests in `apps/api/src/grading/grading-openai-runtime.test.ts` that fail before `resolveOpenAiCredentials` and `createGradingOpenAiClient` host coalescing are implemented.
- **Target files and symbols**: `apps/api/src/grading/grading-openai-runtime.test.ts` (import `createGradingOpenAiClient` and `resolveOpenAiCredentials` from `./grading-openai-runtime`; add `describe('resolveOpenAiCredentials', ...)` and `describe('createGradingOpenAiClient', ...)`).
- **Steps**:
  1. Import `createGradingOpenAiClient` and `resolveOpenAiCredentials` from `./grading-openai-runtime` at the top of `apps/api/src/grading/grading-openai-runtime.test.ts`.
  2. Append `describe('resolveOpenAiCredentials', () => { ... })` testing:
     - returns trimmed `apiKey` (`'sk-live-key'`) and `undefined` `baseURL` when `OPENAI_API_KEY` is `'  sk-live-key  '` and `OPENAI_BASE_URL` is unset;
     - normalizes empty (`''`) and whitespace-only (`'   \t\n  '`) `OPENAI_BASE_URL` to `undefined`;
     - trims surrounding whitespace on a configured `OPENAI_BASE_URL` (`'  https://gateway.example.com/v1  '` -> `'https://gateway.example.com/v1'`);
     - throws `/OPENAI_API_KEY environment variable is required/` when `OPENAI_API_KEY` is unset, empty (`''`), or whitespace-only (`'   '`).
  3. Append `describe('createGradingOpenAiClient', () => { ... })` testing that when `process.env.OPENAI_BASE_URL` is temporarily set to `'https://ambient-proxy.example.com/v1'` (restored in `finally`) and `createGradingOpenAiClient({ apiKey: 'sk-test', baseURL: undefined })` is called, `client.baseURL` equals `OFFICIAL_OPENAI_BASE_URL` (`'https://api.openai.com/v1'`), `client.timeout` equals `GRADING_OPENAI_TIMEOUT_MS`, and `client.maxRetries` equals `GRADING_OPENAI_MAX_RETRIES`.
  4. In `describe('resolveVisionRuntime', ...)`, add an assertion that padded `OPENAI_API_KEY: '  sk-openai  '` returns trimmed `runtime.apiKey === 'sk-openai'`, whitespace-only `OPENAI_API_KEY: '   '` throws `/OPENAI_API_KEY environment variable is required/`, and a spy `config.get` confirms `resolveVisionRuntime` never reads `'OPENAI_BASE_URL'`.
- **Success criteria**: `grading-openai-runtime.test.ts` fails in `resolveOpenAiCredentials` (missing export) and `createGradingOpenAiClient` (ambient `process.env.OPENAI_BASE_URL` currently leaks into `client.baseURL`).
- **Verify**: `pnpm --filter @writebuddy/api exec node --import tsx --test src/grading/grading-openai-runtime.test.ts` exits non-zero (a 0 exit code at this step is a failure).

### Task 1.2 — Implement `resolveOpenAiCredentials` and `createGradingOpenAiClient` fallback in `grading-openai-runtime.ts` (TDD Green)
- **Goal**: Export `OpenAiCredentials` and `resolveOpenAiCredentials(config)` and coalesce `baseURL` in `createGradingOpenAiClient` so all unit tests and API typecheck pass.
- **Target files and symbols**: `apps/api/src/grading/grading-openai-runtime.ts` (`OpenAiCredentials`, internal `resolveRequiredOpenAiApiKey`, `resolveOpenAiCredentials`, `resolveVisionRuntime`, `createGradingOpenAiClient`).
- **Steps**:
  1. Export `type OpenAiCredentials = { apiKey: string; baseURL: string | undefined };` in `apps/api/src/grading/grading-openai-runtime.ts`.
  2. Add internal `function resolveRequiredOpenAiApiKey(config: GradingModelConfigReader): string` that calls `trimConfig(config, 'OPENAI_API_KEY')` and throws `new Error('OPENAI_API_KEY environment variable is required')` when empty/undefined.
  3. Export `function resolveOpenAiCredentials(config: GradingModelConfigReader): OpenAiCredentials` returning `{ apiKey: resolveRequiredOpenAiApiKey(config), baseURL: trimConfig(config, 'OPENAI_BASE_URL') }`.
  4. Update `resolveVisionRuntime(config)` to call `resolveRequiredOpenAiApiKey(config)` for `apiKey` (never touching `OPENAI_BASE_URL`) and keep `baseURL: trimConfig(config, 'OPENAI_VISION_BASE_URL') || OFFICIAL_OPENAI_BASE_URL` unchanged.
  5. In `createGradingOpenAiClient(options: { apiKey: string; baseURL?: string })`, pass `baseURL: options.baseURL?.trim() || OFFICIAL_OPENAI_BASE_URL` to `new OpenAI({ ... })` so `undefined`/blank `baseURL` never falls back to ambient `process.env.OPENAI_BASE_URL`.
- **Success criteria**: All suites in `grading-openai-runtime.test.ts` pass and `@writebuddy/api` typechecks cleanly.
- **Verify**: `pnpm --filter @writebuddy/contracts build && pnpm --filter @writebuddy/api exec node --import tsx --test src/grading/grading-openai-runtime.test.ts && pnpm --filter @writebuddy/api typecheck` exits 0 and prints `fail 0`.

## Todo

- [x] Task 1.1: Write failing unit tests for `resolveOpenAiCredentials` and `createGradingOpenAiClient` in `grading-openai-runtime.test.ts`
- [x] Task 1.2: Implement `resolveOpenAiCredentials` and `createGradingOpenAiClient` fallback in `grading-openai-runtime.ts` and pass unit tests + typecheck

## Verification

- `pnpm --filter @writebuddy/contracts build && pnpm --filter @writebuddy/api exec node --import tsx --test src/grading/grading-openai-runtime.test.ts && pnpm --filter @writebuddy/api typecheck` exits 0 (`fail 0`).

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
