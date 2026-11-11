---
phase: 2
title: "Phase 2: Controller user attribution, stats aggregation test, and CI gate"
status: pending
priority: P1
effort: "0.5h"
dependencies: [1]
---

# Phase 2: Controller user attribution, stats aggregation test, and CI gate

<!-- Updated: Red Team & Validation Session 1 - non-tautological AiUsageStatsService pipeline + fixture rollup assertions -->

## Goal

Forward authenticated `userId` from `GradingController.submitFileGrading` to `FileExtractionService.extractText`, verify via non-tautological pipeline evaluation that `AiUsageStatsService.getStats` aggregates `'extraction'` usage (both `success: true` and billed `success: false` rows) and USD cost on `gpt-6-luna`, and pass the full workspace CI suite.

## Files to Create / Modify

- Modify: `apps/api/src/grading/grading.controller.ts`
- Modify: `apps/api/src/grading/grading.controller.test.ts`
- Create: `apps/api/src/ai-usage-log/ai-usage-stats.service.test.ts`

## Requirements

- [x] Update `GradingController.submitFileGrading` (`apps/api/src/grading/grading.controller.ts:178`) to call `this.fileExtractionService.extractText(file, userId)`.
- [x] Assert in `apps/api/src/grading/grading.controller.test.ts` that `submitFileGrading` forwards `(file, userId)` to `fileExtractionService.extractText`.
- [x] Add unit test `apps/api/src/ai-usage-log/ai-usage-stats.service.test.ts` verifying `AiUsageStatsService.getStats` (`apps/api/src/ai-usage-log/ai-usage-stats.service.ts:11-64`) emits no `type` or `success` filter in `$match` and accurately rolls up raw `AiUsageLogEntry` fixtures containing `'grading'` + `'extraction'` (`success: true` and `success: false` `empty_response`) rows into `(date, model)` stats and `estimatedCostUsd` via `computeCost` for `gpt-6-luna`.
- [x] Pass full workspace verification `pnpm run test:ci`.

## Tasks & Steps

### Task 2.1 — Write failing controller test for `userId` forwarding in `submitFileGrading` (Red Phase)
- **Goal:** Pin `userId` forwarding from `GradingController.submitFileGrading` to `FileExtractionService.extractText` with a failing unit test first.
- **Target files and symbols:**
  - `apps/api/src/grading/grading.controller.test.ts` (`createControllerContext`, `describe('GradingController file submissions', ...)`)
- **Steps:**
  1. In `apps/api/src/grading/grading.controller.test.ts` (`createControllerContext` around line 438), update `extraction` stub to record calls:
     `extractTextCalls: [] as Array<{ file: Express.Multer.File; userId: string | undefined }>` and push `{ file, userId }` inside `async extractText(file: Express.Multer.File, userId?: string)`. Include `extraction` in the object returned by `createControllerContext` (around line 494).
  2. In `it('grades extracted file content through the existing grading service', ...)` (around line 47), capture `const file = createMulterFile();`, pass `file` to `submitFileGrading(file, validBody(), 'user-1', context.request)`, and assert `assert.deepEqual(context.extraction.extractTextCalls, [{ file, userId: 'user-1' }])`.
- **Success criteria:** Test runs and fails with `userId: undefined` vs `'user-1'` before editing `grading.controller.ts`.
- **Verify:** `node --import tsx --test apps/api/src/grading/grading.controller.test.ts` exits non-zero with an assertion failure on `extractTextCalls`; exiting `0` before editing `grading.controller.ts` is a failure.

### Task 2.2 — Forward `userId` in `GradingController.submitFileGrading` (Green Phase)
- **Goal:** Pass `userId` from `GradingController.submitFileGrading` into `this.fileExtractionService.extractText(file, userId)`.
- **Target files and symbols:**
  - `apps/api/src/grading/grading.controller.ts` (`GradingController.submitFileGrading`, line 178)
- **Steps:**
  1. In `apps/api/src/grading/grading.controller.ts` at line 178, update `const content = await this.fileExtractionService.extractText(file);` to `const content = await this.fileExtractionService.extractText(file, userId);`.
- **Success criteria:** `grading.controller.test.ts` passes with `extractTextCalls` recording `{ file, userId: 'user-1' }`.
- **Verify:** `node --import tsx --test apps/api/src/grading/grading.controller.test.ts` exits `0` and prints `# fail 0`.

### Task 2.3 — Add non-tautological `AiUsageStatsService.getStats` test and run full CI gate
- **Goal:** Prove `AiUsageStatsService.getStats` leaves `'extraction'` and `success: false` rows unfiltered in its MongoDB aggregation pipeline and rolls up raw `AiUsageLogEntry` fixtures into accurate `callCount`, token totals, and `estimatedCostUsd` on `gpt-6-luna`, then verify `pnpm run test:ci` passes.
- **Target files and symbols:**
  - Create `apps/api/src/ai-usage-log/ai-usage-stats.service.test.ts` (`AiUsageStatsService.getStats`)
- **Steps:**
  1. Create `apps/api/src/ai-usage-log/ai-usage-stats.service.test.ts` using `node:test` and `node:assert/strict`.
  2. Build an in-memory Mongo `aggregate(pipeline)` fake over `AiUsageLogEntry[]` fixtures that actually executes `$match` (evaluating `$gte`/`$lte` on `createdAt`, equality on `model`, and any other keys present in `$match` so an unexpected `type` or `success` filter actually excludes rows!), `$group` (grouping by `YYYY-MM-DD` UTC date + `model` and summing `promptTokens`, `completionTokens`, `totalTokens`), and `$sort` (`_id.date` descending), while also capturing `pipeline` for structural assertions.
  3. Seed three `AiUsageLogEntry` fixtures on `2026-11-11` for `model: 'gpt-6-luna'`:
     - Row 1: `type: 'grading'`, `success: true`, `promptTokens: 300_000, completionTokens: 100_000, totalTokens: 400_000`
     - Row 2: `type: 'extraction'`, `success: true`, `promptTokens: 150_000, completionTokens: 40_000, totalTokens: 190_000`
     - Row 3: `type: 'extraction'`, `success: false`, `failureCode: 'empty_response'`, `promptTokens: 50_000, completionTokens: 60_000, totalTokens: 110_000`
     Assert `getStats()` emits no `$match` stage when unfiltered, aggregates all 3 rows (`callCount: 3`, `promptTokens: 500_000`, `completionTokens: 200_000`, `totalTokens: 700_000`, `estimatedCostUsd: 0.15`), and that `getStats('2026-11-11T00:00:00.000Z', '2026-11-11T23:59:59.999Z', 'gpt-6-luna')` emits `$match` containing ONLY `createdAt` and `model` keys (`Object.keys(matchStage)` equals `['createdAt', 'model']`).
  4. Run the full workspace CI gate `pnpm run test:ci` (`pnpm test && pnpm run test:deploy-workflow && pnpm run check`).
- **Success criteria:** `ai-usage-stats.service.test.ts` passes and `pnpm run test:ci` exits `0` across all workspaces.
- **Verify:** `pnpm run test:ci` exits `0` with zero failing tests, zero deploy-workflow errors, and zero build/typecheck errors.

## Todo

- [x] Task 2.1: Add failing controller unit test asserting `submitFileGrading` passes `(file, userId)` to `extractText`
- [x] Task 2.2: Pass `userId` in `GradingController.submitFileGrading` and verify controller tests pass
- [x] Task 2.3: Add non-tautological `ai-usage-stats.service.test.ts` and pass `pnpm run test:ci`

## Verification

- `node --import tsx --test apps/api/src/grading/grading.controller.test.ts` exits `0`.
- `node --import tsx --test apps/api/src/ai-usage-log/ai-usage-stats.service.test.ts` exits `0`.
- `pnpm run test:ci` exits `0`.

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
