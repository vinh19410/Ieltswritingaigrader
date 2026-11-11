---
phase: 1
title: "Phase 1: TDD token alignment and drift/stamper guards"
status: done
priority: P1
effort: "0.3h"
dependencies: []
---

<!-- Updated: Red-Team & Validation Session 1 - two-sided outbound assertion, typed requests, single-match stamper regex guard, CJS path helper, and Phase 1 typecheck -->

# Phase 1: TDD token alignment and drift/stamper guards

## Goal

Export `GRADING_MAX_COMPLETION_TOKENS = 12000` from dependency-free `grading-openai-runtime.ts`, verify outbound `max_completion_tokens: 12000` in `GradingService.gradeEssay`, align `GRADING_EVAL_MAX_COMPLETION_TOKENS` in `call-grading-model.ts` to the plain integer literal `12000` via strict red-green TDD, and pin runtime parity plus `stamp-writing-framework-baseline.ts` literal regex compatibility in unit tests.

## Files to Create / Modify

- Modify: `apps/api/src/grading/grading-openai-runtime.ts`
- Modify: `apps/api/src/grading/grading.service.ts`
- Modify: `apps/api/src/grading/grading-openai-runtime.test.ts`
- Modify: `apps/api/src/grading/grading-result-persistence.spec.ts`
- Modify: `apps/api/src/grading-evals/call-grading-model.test.ts`
- Modify: `apps/api/src/grading-evals/call-grading-model.ts`

## Tasks & Steps

### Task 1.1 — Export `GRADING_MAX_COMPLETION_TOKENS` from `grading-openai-runtime.ts` and verify `GradingService` outbound budget
- **Goal**: Expose `GRADING_MAX_COMPLETION_TOKENS = 12000` from `apps/api/src/grading/grading-openai-runtime.ts` without NestJS decorator dependencies, consume it in `GradingService`, and verify both the constant value and `GradingService.gradeEssay`'s outbound `max_completion_tokens` payload.
- **Target files and symbols**:
  - `apps/api/src/grading/grading-openai-runtime.ts` (new exported constant `GRADING_MAX_COMPLETION_TOKENS = 12000`)
  - `apps/api/src/grading/grading.service.ts` (import `GRADING_MAX_COMPLETION_TOKENS` from `./grading-openai-runtime` at lines 16–20; remove local `const GRADING_MAX_COMPLETION_TOKENS = 12000` and comment at lines 37–41; retain `max_completion_tokens: GRADING_MAX_COMPLETION_TOKENS` at line 140)
  - `apps/api/src/grading/grading-openai-runtime.test.ts` (`describe('grading OpenAI runtime budget', ...)` at lines 23–29)
  - `apps/api/src/grading/grading-result-persistence.spec.ts` (`createOpenAiClient` at lines 739–759 and `describe('grading result persistence', ...)` near lines 89–101)
- **Steps**:
  1. In `apps/api/src/grading/grading-openai-runtime.ts`, export `export const GRADING_MAX_COMPLETION_TOKENS = 12000;` right after `GRADING_OPENAI_MAX_ATTEMPTS = 2;`, moving the reasoning-model + Task 2 `logicAnalysis`/`sentenceCorrections` headroom comment above it.
  2. In `apps/api/src/grading/grading.service.ts`, add `GRADING_MAX_COMPLETION_TOKENS` to the `./grading-openai-runtime` import block (lines 16–20) and delete the duplicate unexported `const GRADING_MAX_COMPLETION_TOKENS = 12000;` and its comment (lines 37–41).
  3. In `apps/api/src/grading/grading-openai-runtime.test.ts`, import `GRADING_MAX_COMPLETION_TOKENS` from `./grading-openai-runtime` and add `assert.equal(GRADING_MAX_COMPLETION_TOKENS, 12000);` inside `describe('grading OpenAI runtime budget', ...)`.
  4. In `apps/api/src/grading/grading-result-persistence.spec.ts`:
     - Add `GRADING_MAX_COMPLETION_TOKENS` to the import from `./grading-openai-runtime` (lines 10–14).
     - Update `function createOpenAiClient(responseBody: unknown, requests: Array<Record<string, unknown>> = [])` at line 739 so `create: async (request: Record<string, unknown>) => { requests.push(request); return { ... }; }` records every outbound request without changing existing single-argument callers.
     - Add an `it('sends GRADING_MAX_COMPLETION_TOKENS on grading completion requests', async () => { ... })` test in `describe('grading result persistence', ...)` that runs `await service.gradeEssay(essayRequest, 'user-1')` with `const requests: Array<Record<string, unknown>> = []` passed to `createOpenAiClient(aiGradingResponse, requests)` and asserts `assert.equal(requests[0]?.max_completion_tokens, GRADING_MAX_COMPLETION_TOKENS)` and `assert.equal(requests[0]?.max_completion_tokens, 12000)`.
- **Success criteria**: `GradingService` sends `max_completion_tokens: 12000` via `GRADING_MAX_COMPLETION_TOKENS` from `grading-openai-runtime.ts`, and both spec files plus `typecheck` pass.
- **Verify**: `pnpm --filter @writebuddy/contracts build && pnpm --filter @writebuddy/api exec node --import tsx --test src/grading/grading-openai-runtime.test.ts src/grading/grading-result-persistence.spec.ts src/grading/grading.service.spec.ts && pnpm --filter @writebuddy/api typecheck` exits `0` and prints `fail 0`.

### Task 1.2 — Write failing TDD red tests for `12000` parity, outbound request/hash propagation, and stamper regex literal format
- **Goal**: Update `apps/api/src/grading-evals/call-grading-model.test.ts` BEFORE editing `call-grading-model.ts` so the test suite fails cleanly on the current `8000` constant (`fail 2`, `pass 2`) and guards both runtime parity and the single-match plain-integer literal format required by `stamp-writing-framework-baseline.ts:161`.
- **Target files and symbols**:
  - `apps/api/src/grading-evals/call-grading-model.test.ts` (`describe('callGradingModel', ...)` and `createOpenAiClient`)
- **Steps**:
  1. In `apps/api/src/grading-evals/call-grading-model.test.ts`, import `existsSync` from `'node:fs'`, `readFile` from `'node:fs/promises'`, `resolve` from `'node:path'`, `GRADING_MAX_COMPLETION_TOKENS` from `'../grading/grading-openai-runtime'`, and `createEvalConfigHash` from `'./eval-artifact-identity'`. Do NOT use `import.meta.*` (`apps/api/tsconfig.json` uses `"module": "commonjs"`, which rejects `import.meta` with `TS1343`); resolve sibling source files via a helper `const resolveEvalSource = (file: string) => existsSync(resolve(__dirname, file)) ? resolve(__dirname, file) : resolve('src/grading-evals', file)`.
  2. Narrow `createOpenAiClient` at line 76 to `function createOpenAiClient(requests: Array<Record<string, unknown>> = [])` with `async create(request: Record<string, unknown>)` (and update `const requests: Array<Record<string, unknown>> = []` at line 37) so `requests[0]?.max_completion_tokens` typechecks cleanly under `tsc --noEmit`.
  3. Update `it('allows enough completion tokens for enriched grading JSON', ...)` to assert:
     - `assert.equal(GRADING_EVAL_MAX_COMPLETION_TOKENS, 12000)`
     - `assert.equal(GRADING_EVAL_MAX_COMPLETION_TOKENS, GRADING_MAX_COMPLETION_TOKENS)`
  4. Add `it('keeps GRADING_EVAL_MAX_COMPLETION_TOKENS as the sole plain integer literal for baseline stamping', async () => { ... })` that reads `resolveEvalSource('call-grading-model.ts')` and `resolveEvalSource('stamp-writing-framework-baseline.ts')` as UTF-8 text and asserts:
     - `assert.ok(stamperSource.includes('/GRADING_EVAL_MAX_COMPLETION_TOKENS\\s*=\\s*(\\d+)/u'))` (proving `stamp-writing-framework-baseline.ts` still uses this exact regex without double-escaping ambiguity)
     - `assert.equal([...source.matchAll(/GRADING_EVAL_MAX_COMPLETION_TOKENS\s*=/gu)].length, 1)` (preventing comments above the declaration from shadowing `source.match(...)`)
     - `const stamperMatch = source.match(/GRADING_EVAL_MAX_COMPLETION_TOKENS\s*=\s*(\d+)/u)` and `assert.equal(Number(stamperMatch?.[1]), GRADING_EVAL_MAX_COMPLETION_TOKENS)`
     - `const declMatch = source.match(/^export const GRADING_EVAL_MAX_COMPLETION_TOKENS[ \t]*=[ \t]*(\d+)[ \t]*;?[ \t]*(?:\/\/[^\r\n]*)?\r?$/mu)` and `assert.equal(Number(declMatch?.[1]), GRADING_EVAL_MAX_COMPLETION_TOKENS)` (rejecting `12_000`, `8000 + 4000`, or imported identifiers).
  5. Update `it('ignores model overall and derives it from integer criteria', async () => { ... })` to pass `const requests: Array<Record<string, unknown>> = []` into `createOpenAiClient(requests)` and additionally assert:
     - `assert.equal(requests[0]?.max_completion_tokens, 12000)`
     - `assert.equal(row.metadata.generationConfigHash, createEvalConfigHash({ maxAttempts: 1, maxCompletionTokens: 12000, model: 'gpt-4o-mini', responseFormat: 'json_object', surface: 'grading' }))`.
- **Success criteria**: `call-grading-model.test.ts` compiles cleanly under `tsc --noEmit` and exits non-zero in the red step with exactly 2 `ERR_ASSERTION` failures (`8000` vs `12000`) and 2 passing tests (literal format check + canary prompt hash check), with zero `TypeError`/`ENOENT`/`ReferenceError`.
- **Verify**: `pnpm --filter @writebuddy/contracts build && pnpm --filter @writebuddy/api typecheck && pnpm --filter @writebuddy/api exec node --import tsx --test src/grading-evals/call-grading-model.test.ts`: `typecheck` exits `0`, and `node --test` exits non-zero printing `tests 4`, `pass 2`, `fail 2` with `AssertionError` (`8000` !== `12000`); a passing exit `0` or any non-assertion runtime error is a verification failure.

### Task 1.3 — Align `GRADING_EVAL_MAX_COMPLETION_TOKENS` to plain literal `12000` (TDD green) and run Phase 1 suites
- **Goal**: Update `apps/api/src/grading-evals/call-grading-model.ts` to `export const GRADING_EVAL_MAX_COMPLETION_TOKENS = 12000` with a safe verbatim comment that contains no `GRADING_EVAL_MAX_COMPLETION_TOKENS =` substring, turning all grading, grading-evals, and typecheck gates green.
- **Target files and symbols**:
  - `apps/api/src/grading-evals/call-grading-model.ts` (`GRADING_EVAL_MAX_COMPLETION_TOKENS` at line 9)
- **Steps**:
  1. In `apps/api/src/grading-evals/call-grading-model.ts`, replace line 9 (`export const GRADING_EVAL_MAX_COMPLETION_TOKENS = 8000`) with these exact lines (do NOT include `GRADING_EVAL_MAX_COMPLETION_TOKENS =` anywhere in the comment):
     ```ts
     // Locked to production GRADING_MAX_COMPLETION_TOKENS (12000) in grading-openai-runtime.ts.
     // Must stay a plain base-10 integer literal because stamp-writing-framework-baseline.ts
     // extracts it from git show via regex.
     export const GRADING_EVAL_MAX_COMPLETION_TOKENS = 12000
     ```
  2. Run `test:grading-evals`, `test:grading`, and `typecheck` to verify all suites turn green.
- **Success criteria**: `test:grading-evals`, `test:grading`, and `typecheck` all exit `0` with `fail 0`.
- **Verify**: `pnpm --filter @writebuddy/contracts build && pnpm --filter @writebuddy/api test:grading-evals && pnpm --filter @writebuddy/api test:grading && pnpm --filter @writebuddy/api typecheck` exits `0` and prints `fail 0` on both test runs.

## Verification

- Covered mechanically by Task 1.1 `Verify`, Task 1.2 `Verify` (red), and Task 1.3 `Verify` (green).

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
