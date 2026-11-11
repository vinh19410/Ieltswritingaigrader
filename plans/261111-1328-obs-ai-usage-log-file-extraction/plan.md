---
title: "Log OpenAI token usage in FileExtractionService"
description: "Record prompt/completion/total tokens, latency, model, user attribution, and sanitized success/error status in AiUsageLogService for FileExtractionService image OCR and PDF extraction calls."
status: in-progress
priority: P2
effort: 1h
issue: 283
branch: vinh19410/obs-ai-usage-log-openai-token-usage-in-fileextra
tags: [api, grading, ai-usage, feature]
blockedBy: []
blocks: []
created: 2026-11-11
---

# Log OpenAI token usage in FileExtractionService

Tracking: #283

## Overview

Record OpenAI token usage (`promptTokens`, `completionTokens`, `totalTokens`), wall-clock `latencyMs`, canonical `OPENAI_MODEL` name, user attribution, and sanitized `success` / `error` / `failureCode` metadata via fire-and-forget `AiUsageLogService.logUsage` on every `FileExtractionService.extractWithOpenAi` invocation so image OCR and PDF essay extraction spend is visible in `/admin` usage and cost statistics (`AiUsageStatsService.getStats`).

This plan is handover-ready for a downstream executor under `--advice` + `--tdd`; every phase file decomposes into self-contained tasks with mechanical `Verify` pass conditions and carries its own literal `## Failure Protocol` block.

## Outcome / Constraints / Non-goals

- **Outcome**:
  - `AiUsageType` in `apps/api/src/ai-usage-log/ai-usage-log.types.ts` includes `'extraction'`.
  - `FileExtractionService` injects `AiUsageLogService` and logs fire-and-forget `type: 'extraction'` usage rows inside `extractWithOpenAi` across successful extractions, empty-text 422 rejections (preserving billed token counts with `failureCode: 'empty_response'`), and OpenAI transport/provider failures (`0` tokens with `failureCode: 'timeout' | 'provider'` and sanitized error diagnostics), while `.docx` and unsupported file types emit zero AI usage rows.
  - `GradingController.submitFileGrading` forwards authenticated `userId` into `FileExtractionService.extractText(file, userId)` (defaulting omitted, `null`, or whitespace `userId` to `'system'`).
  - `AiUsageStatsService.getStats` includes all `'extraction'` rows (both `success: true` and billed `success: false` empty-response rows) in `(date, model)` rollups and `estimatedCostUsd` via `computeCost`.
- **Constraints**:
  - Fire-and-forget `logUsage` only — usage logging must never add request latency or fail file extraction if MongoDB logging rejects.
  - Sanitize provider error strings written to `ai_usage_logs.error` (`formatExtractionProviderError`): never persist raw upstream `APIError` bodies, `OPENAI_BASE_URL` proxy URLs, bearer tokens, `data:` URIs, uploaded filenames (`file.originalname`), or essay text.
  - Normalize `response.usage` counters via finite non-negative integer coercion (`toNonNegativeTokenCount`) so non-standard `OPENAI_BASE_URL` proxy responses cannot write strings or `NaN` into `ai_usage_logs`.
  - Log `this.model` (resolved via `resolveSharedOpenAiModel`, e.g. `'gpt-6-luna'`) rather than provider snapshot IDs so `MODEL_PRICING[model]` resolves accurately in `computeCost`.
  - Keep `apps/api/src/grading/file-extraction.service.ts` under 200 lines.
  - Operational note: `latencyMs` reflects full `openai.chat.completions.create` wall time (including any internal OpenAI SDK retries). On 422/500 extraction errors, `GradingController.submitFileGrading` releases reserved grading quota (`ThrottleModule` bounds repeated failed uploads while `AiUsageStatsService.getStats` still surfaces billed 422 token spend because `success: false` rows are not filtered out).
- **Non-goals**:
  - No changes to `'grading'` or `'grading_rewrite'` usage semantics or `telemetry/report-wait-baseline.ts`.
  - No changes to OpenAI extraction prompts, `OPENAI_EXTRACTION_MAX_COMPLETION_TOKENS` (`8000`), client timeout (`13_000`), SDK `maxRetries`, or `MODEL_PRICING` rates.
  - No MongoDB schema migrations, index changes, historical row backfills, or `/admin` UI layout changes.
  - No `referenceId` on `'extraction'` rows (extraction runs before an `essays` document exists).

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | Add `'extraction'` `AiUsageType` and instrument `FileExtractionService.extractWithOpenAi` with TDD coverage across success, empty-output 422, sanitized provider/timeout errors, token/userId guards, and non-OpenAI paths | P1 |
| 2 | Thread `userId` from `GradingController.submitFileGrading`, pin non-tautological `AiUsageStatsService` aggregation for `'extraction'` rows, and pass full workspace CI checks | P1 |

## Phases

| # | Phase | Status |
|---|-------|--------|
| 1 | [Phase 1: Extraction AI usage logging and unit tests](./phase-01-start.md) | Pending |
| 2 | [Phase 2: Controller user attribution, stats aggregation test, and CI gate](./phase-02-controller-attribution-and-stats.md) | Pending |

## Success Criteria

- [ ] `AiUsageType` includes `'extraction'` and `FileExtractionService` logs exactly one `'extraction'` usage row per OpenAI call (success, empty-response 422 with billed finite tokens, and provider/timeout failure with zero tokens and sanitized error string), and zero rows for `.docx` or unsupported extensions.
- [ ] `GradingController.submitFileGrading` forwards authenticated `userId` to `FileExtractionService.extractText(file, userId)`, with omitted/`null`/blank `userId` defaulting to `'system'`.
- [ ] `AiUsageStatsService.getStats` aggregates `'extraction'` token counts (including billed `success: false` rows) and `estimatedCostUsd` alongside other usage types for `gpt-6-luna`.
- [ ] `pnpm run test:ci` exits `0` with all unit tests, deploy workflow checks, builds, and typechecks passing.

## Red Team Review

### Session — 2026-11-11
**Findings:** 6 deduplicated from 2 hostile reviewers (`RedTeamSecurityAdversary`, `RedTeamAssumptionDestroyer`) (6 accepted, 0 rejected)
**Severity breakdown:** 0 Critical, 3 High, 3 Medium

| # | Finding | Severity | Disposition | Applied To |
|---|---------|----------|-------------|------------|
| 1 | Sanitize provider `error` strings before persisting to `ai_usage_logs.error` so `OPENAI_BASE_URL` proxy URLs, bearer tokens, `data:` URIs, and reflected `APIError` bodies never leak | High | Accept | `plan.md`, Phase 1 |
| 2 | Make Task 1.1 Red-Phase `.docx` setup and pre-signature `extractText` call deterministic so weaker handover executors hit only the intended assertion failure | High | Accept | Phase 1 |
| 3 | Replace pre-grouped mock echo in Task 2.3 with exact `pipeline` stage assertions plus in-memory `$match`/`$group` evaluation over `'grading'` + `'extraction'` (`success: true` and `success: false`) fixtures | High | Accept | Phase 2 |
| 4 | Guard `response.usage` counters via finite non-negative integer helper (`toNonNegativeTokenCount`) against string/`NaN`/negative proxy values | Medium | Accept | `plan.md`, Phase 1 |
| 5 | Guard `userId` resolution against runtime `null`/non-string values (`typeof userId === 'string' && userId.trim() ? userId.trim() : 'system'`) | Medium | Accept | `plan.md`, Phase 1 |
| 6 | Document `latencyMs` SDK retry semantics and 422 quota-refund visibility in `plan.md` Constraints | Medium | Accept | `plan.md` |

### Whole-Plan Consistency Sweep
- Files reread: `plan.md`, `phase-01-start.md`, `phase-02-controller-attribution-and-stats.md`
- Decision deltas checked: 6 (sanitized `formatExtractionProviderError`, deterministic `.docx` + Red-Phase cast, non-tautological `AiUsageStatsService` test, `toNonNegativeTokenCount`, `userId?: string | null` runtime guard, `latencyMs`/quota notes)
- Reconciled stale references: 4 (updated raw `err.message` references in Phase 1 Tasks 1.1/1.2, updated `userId.trim()` in Phase 1 Task 1.2, updated `response.usage?.prompt_tokens ?? 0` to `toNonNegativeTokenCount`, updated Task 2.3 test design)
- Unresolved contradictions: 0

## Validation Log

### Session 1 — 2026-11-11
- **Mode:** Autonomous (`ak-vibe --ship --beta --advice`)

#### Verification Results
- **Tier:** Light + Contract Verifier (2 phases)
- **Claims checked:** 12
- **Verified:** 12 | **Failed:** 0 | **Unverified:** 0
- **Callers verified (`Contract Verifier`):** `FileExtractionService.extractText` has 1 production caller (`apps/api/src/grading/grading.controller.ts:178`) and 1 test stub (`apps/api/src/grading/grading.controller.test.ts:439`); `new FileExtractionService` has 0 manual instantiation sites outside NestJS DI (`apps/api/src/grading/grading.module.ts:30`).
- **Open questions requiring user input:** 0 (all decisions grounded in Issue #283 and verified repository conventions).

### Whole-Plan Consistency Sweep
- Files reread: `plan.md`, `phase-01-start.md`, `phase-02-controller-attribution-and-stats.md`
- Decision deltas checked: 6
- Reconciled stale references: 0 remaining
- Unresolved contradictions: 0

<!-- slug: obs-ai-usage-log-file-extraction -->
