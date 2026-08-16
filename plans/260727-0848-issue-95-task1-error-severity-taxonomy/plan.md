---
title: "Issue #95: Task 1 Error Severity Taxonomy"
description: "Add severity levels + error taxonomy to Task 1 grading with server-side enforcement and UI sorting"
status: pending
priority: P1
effort: "20h"
tags: [grading, taxonomy, task1, severity, tdd]
created: 2026-07-27
---

# Issue #95: Task 1 Error Severity Taxonomy — TDD Implementation Plan

> **Rebase required (2026-08-15):** the stricter TR/TA grading plan
> (`260815-2012-cham-gat-hon-tr-ta-bat-nhieu-loi-hon-task1-task2`, issue #197)
> landed changes to the shared taxonomy/enforcement surfaces
> (`task1-error-taxonomy.ts` now 23 codes, contracts gained
> `TASK2_TR_ERROR_TYPES` + task2 enforcement, prompt builder renders a shared
> per-task taxonomy block). Re-scope this plan's phases against the new state
> before cooking it.

## Overview

Implement error severity taxonomy (4 levels: critical, major, minor, low) + fixed error types for Task 1 writing grading. Add server-side band-adaptive coverage filtering, strict JSON schema validation with rewrite enforcement, and UI sort/badge rendering. Backward-compatible with existing results; legacy errors degrade gracefully.

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | Add `severity` enum + `errorType` optional fields to grammar error schema | P1 |
| 2 | Create Task 1 error taxonomy mapping (errorType → criterion → defaultSeverity → descriptor anchor) | P1 |
| 3 | Implement band-adaptive coverage filter (critical+major only at band ≤6.0, all 4 levels at band ≥6.5) server-side | P1 |
| 4 | Enforce rewrite requirement + guidance for critical/major Task 1 errors via standalone validator + app-level retry | P1 |
| 5 | Upgrade runtime: `OPENAI_MODEL_TASK1` env hook, 120s timeout, 1 retry, validation inside attempt loop (currently 60s/0 retries) | P1 |
| 6 | Add 3 eval metrics: rewrite-presence rate, cross-criterion duplicate rate, severity stability | P1 |
| 7 | UI: severity sort + badge in criterion tabs; neutral degradation for legacy results | P1 |

## Phases

| # | Phase | Status |
|---|-------|--------|
| 1 | [Phase 1: Taxonomy + Schema Foundation](./phase-01-taxonomy-schema-foundation.md) | Pending |
| 2 | [Phase 2: Enforcement + Strict Validation](./phase-02-enforcement-strict-validation.md) | Pending |
| 3 | [Phase 3: Runtime Hardening + Model Hook](./phase-03-runtime-hardening.md) | Pending |
| 4 | [Phase 4: UI + Documentation](./phase-04-ui-documentation.md) | Pending |

## Acceptance Criteria

- [x] All 7 issue requirements traceable to phase deliverables
- [ ] Phase 1: taxonomy + schema foundation (no behavior enforcement) unit-tested, 0 model calls
- [ ] Phase 2: standalone enforcement validator + app-level retry (tests with fake AI output)
- [ ] Phase 3: runtime env hook + timeout/retry/validation-inside-loop hardening integrated
- [ ] Phase 4: UI severity sort + badge rendering + legacy neutral degradation
- [ ] Backward-compat verified: existing stored results parse/render without error
- [ ] `ak plan validate` passes; red-team blockers 1-3 + 6 important findings resolved

## Resolutions (Red-Team Blockers)

### Resolution 1: Kill Broken superRefine; Use Standalone Validator
**Status**: Resolved (blocker 1)
`generatedGradingResponseSchema` has NO `essay` field (verified: `packages/contracts/src/grading-contracts.ts:205-214`). So `data.essay?.task` was always undefined, falling through to `'task2'`, making Task 1 enforcement null-routed.
- REMOVED: all `.superRefine` additions to `generatedGradingResponseSchema`
- ADDED: standalone exported validator `validateGeneratedGradingResponse(response, task)` in NEW file `packages/contracts/src/grading-generated-response-enforcement.ts`
- CALL SITE: `grading.service.ts` line ~179, AFTER `generatedGradingResponseSchema.safeParse` succeeds, with real `essay.task` value
- TASK 2 PATH: documented no-op through validator with unit test asserting task2 input always passes

### Resolution 2: Schema-Reject Recovery Must Be App-Level
**Status**: Resolved (blocker 2)
OpenAI SDK `maxRetries` only retries transport errors (connection, 5xx), NOT schema validation rejections (HTTP 200 with invalid JSON). Moving validation + Task 1 enforcement INSIDE the attempt loop.
- `GRADING_OPENAI_TIMEOUT_MS` 60_000 → 120_000 (at `grading-openai-runtime.ts:3`)
- `GRADING_OPENAI_MAX_RETRIES` 0 → 1 (transport errors only; true scope documented)
- `GRADING_OPENAI_MAX_ATTEMPTS` 1 → 2; move schema validation + Task 1 enforcement INSIDE loop (attempt AI → parse → validate → align+filter; if validation fails, retry)
- WORST-CASE WALL CLOCK: 2 × 120s = 240s. UPSTREAM TIMEOUT CHECK: `apps/api/src/main.ts` (no global timeout found; Dockerfile and docker-compose have no explicit gateway timeout). No upstream limit identified; per-attempt 120s is safe.
- TRADE-OFF STATED: rejected response costs 2 model calls (cost + latency) per request

### Resolution 3: Defer json_schema Strict Mode Entirely
**Status**: Resolved (blocker 3, deferred)
OpenAI `response_format: json_schema` with `strict: true` requires all properties in `required`, `additionalProperties: false`, no unions, no array length constraints. Current schema has `z.union([strengthItemSchema, z.string()])` (line 71) and `.max(10)` (line 136), incompatible with strict mode. Deferring to separate issue.
- REMOVED: response_format switch from phase 2 scope
- KEPT: `response_format: { type: 'json_object' }` unchanged
- RECORDED: deferred section below

## Locked Decisions

### Decision 1: Band-Adaptive Coverage Filter (Server-Side)
**Locked**: Band filter runs SERVER-SIDE in post-process using computed `overallBand`, never in the prompt (self-referential).
- Band ≤ 6.0 → show only `critical` + `major` (filter before persistence)
- Band ≥ 6.5 → show all 4 levels
- Why: Avoids self-referential prompt logic; clean separation of AI generation and business rule filtering
- How to apply: In `grading.service.ts` after schema validation, before persistence to `grading_results`

### Decision 2: Model Resolution + ENV Hook
**Locked**: `OPENAI_MODEL` already set to `gpt-5.4-mini` in `.env` (verified in current state). Add `OPENAI_MODEL_TASK1` env hook that **defaults to the resolved `OPENAI_MODEL`** value. Ops can point Task 1 at a stronger model later via env alone with zero code deploy.
- Why: Current model is already strong; hook allows future ops flexibility without redeployment
- How to apply: In `grading.service.ts` constructor, resolve `OPENAI_MODEL_TASK1` with fallback to `OPENAI_MODEL`; thread task into model selection

### Decision 3: Timeout + Retry Hardening
**Locked**: Raise `GRADING_OPENAI_TIMEOUT_MS` 60s → 120s and `GRADING_OPENAI_MAX_RETRIES` 0 → 1 (located in `apps/api/src/grading/grading-openai-runtime.ts`).
- Why: Schema strictness raises rejection rate; 1 retry + 120s timeout provides recovery margin
- How to apply: Update constants in `grading-openai-runtime.ts`; verify `grading-result-persistence.spec.ts` test expectations match new values

### Decision 4: Enforcement Location + Task Threading
**Locked**: `validateGeneratedGradingResponse(response, task)` enforcement (rewrite requirement + guidance) is a STANDALONE exported function in `packages/contracts/src/grading-generated-response-enforcement.ts`, called explicitly in `grading.service.ts` INSIDE the attempt loop. Task must be threaded via function parameter (not schema access). Do NOT add superRefine to schema (schema lacks `essay` field; blocked at compile time). Do NOT trust the model's `criterion` field; derive it server-side from `errorType` via taxonomy.
- Why: Backward-compat: read schema must accept any old result; new enforcement only on fresh AI output. Standalone validator allows app-level retry on failure.
- How to apply: Call `validateGeneratedGradingResponse(validated.data, essay.task)` after schema validation, before alignment, inside retry loop

### Decision 5: Eval Gate External Blocker
**Locked**: Eval metrics are implemented + documented, but the eval commands and gate criteria are recorded as an **external blocker** in the PR. Eval gate does NOT block this PR's merge; owner runs it separately after merge.
- Why: Live eval calls the model and costs money; can run after code lands
- How to apply: Document exact eval commands + gate pass/fail criteria in `grading-eval-metrics.ts`; state in PR description "Eval gate: external blocker"

## Deferred

### JSON Schema Strict Mode (to separate issue)
Originally planned for Phase 2 as "Switch to strict mode for better schema enforcement." Deferred due to API incompatibility.
- **Evidence**: OpenAI strict mode requires all `required` properties, `additionalProperties: false`, no unions, no array constraints
- **Current schema blocker**: `z.union([strengthItemSchema, z.string()])` (line 71) and `.max(10)` (line 136) are incompatible
- **Work needed**: Restructure response schema to emulate optionals via nullable unions or move constraints to post-parse validation
- **Scope impact**: Drops no required scope (item 1-7 of requirements); the strict mode switch was advisory effort-to-impact guidance, not a requirement

## Success Metrics (from Issue #95)

| Metric | Target |
|--------|--------|
| Rewrite-presence rate (critical/major Task 1) | ≥ 95% |
| Cross-criterion duplicate rate (same error span in 2+ criteria) | < 2% |
| Severity stability (same errorType, consistent severity assignment) | ≥ 98% |
| Schema validation rejection rate (Task 1 strict mode) | ≤ 5% |
| Test coverage for taxonomy + derivation | ≥ 95% |
| Backward-compat: legacy result parse success | 100% |

## Open Questions

None. All 4 locked decisions fully resolve the design fork on band filtering, model selection, enforcement location, and eval gating.

<!-- slug: issue-95-task1-error-severity-taxonomy -->