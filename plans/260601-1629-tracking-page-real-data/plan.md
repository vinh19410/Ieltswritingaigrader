---
title: "Tracking Page Real Data Integration"
description: "Replace hardcoded tracking page with real user progress data from MongoDB, add pre-computed stats, user settings for target band"
status: pending
priority: P1
branch: "main"
tags: [tracking, progress, stats, user-settings]
blockedBy: []
blocks: []
created: "2026-06-01T09:37:02.558Z"
createdBy: "ck:plan"
source: skill
---

# Tracking Page Real Data Integration

## Overview

Wire the `/tracking` page (`ErrorTracking.tsx`) to real user data. Currently fully hardcoded with static mock data. The raw data (band scores, errors, criteria) already exists in `essays` + `grading_results` MongoDB collections — needs aggregation endpoint, pre-computed stats, and frontend wiring.

Also adds user settings module for target band (user-configurable 4.0–9.0).

## Context

- Brainstorm report: `plans/reports/brainstorm-260601-1629-tracking-page-real-data-report.md`
- Existing data: `essays` collection (userId, task, type, wordCount, submittedAt) + `grading_results` (overallBand, 4 criteria scores, errors[], gradedAt)
- Indexes: `{ userId: 1, gradedAt: -1 }` already exists on grading_results

## Phases

| Phase | Name | Status | Effort |
|-------|------|--------|--------|
| 1 | [Contracts](./phase-01-contracts.md) | Pending | 1h |
| 2 | [Backend User Settings](./phase-02-backend-user-settings.md) | Pending | 1.5h |
| 3 | [Backend Tracking Module](./phase-03-backend-tracking-module.md) | Pending | 3h |
| 4 | [Frontend API + Query](./phase-04-frontend-api-query.md) | Pending | 1h |
| 5 | [Frontend Wire ErrorTracking](./phase-05-frontend-wire-errortracking.md) | Pending | 2h |
| 6 | [Frontend Empty State + Settings](./phase-06-frontend-empty-state-settings.md) | Pending | 1.5h |

## Dependencies

- Phase 2, 3 depend on Phase 1 (contracts)
- Phase 4 depends on Phase 1 (types)
- Phase 5 depends on Phase 3, 4
- Phase 6 depends on Phase 2, 5

## Key Decisions

- Pre-computed stats (not realtime aggregation) — recompute after each grading via EventEmitter
- All-time band history (no time filter)
- Target band stored in separate `user_settings` collection (nullable — can be unset)
- Cap bandHistory at 100 entries in response
- Event-based decoupling between GradingModule and TrackingModule (no circular dependency)
- Simple deduplication on recompute (no complex retry — stale stats self-heal on next GET)
- By Criteria chart shows last 5 submissions per criteria
- Use `useQuery` (not useSuspenseQuery — no Suspense infrastructure in project)
- Query options use function pattern (matching existing codebase)
- Error breakdown includes `trend` field (up/down/stable) for UI arrows
- MongoDB projection on recompute query (only fetch needed fields)
- targetProgress formula guards against div-by-zero (targetBand=4.0)

## Validation Log

### Session 1 — 2026-06-01
**Trigger:** User requested `/ck:plan validate`
**Questions asked:** 4

#### Questions & Answers

1. **[Architecture]** Phase 3: Khi grading hoàn tất, cách nào trigger recompute stats?
   - Options: Direct injection (Recommended) | Event-based (NestJS EventEmitter) | MongoDB Change Streams
   - **Answer:** Event-based (NestJS EventEmitter)
   - **Rationale:** Eliminates circular dependency between GradingModule and TrackingModule entirely. Loose coupling allows independent testing.

2. **[Assumptions]** Phase 3: Nếu recompute stats fail sau khi grading xong, behavior mong muốn là gì?
   - Options: Silent fail + stale data (Recommended) | Fail loudly + force retry | Background retry queue
   - **Answer:** Background retry queue
   - **Rationale:** Ensures stats eventually converge without blocking user or losing updates silently.

3. **[Scope]** Phase 5: By Criteria tab — với data thật (50+ submissions), chart nên hiển thị thế nào?
   - Options: Current vs Previous only (Recommended) | All submissions | Last 5 submissions
   - **Answer:** Last 5 submissions
   - **Rationale:** Matches current mock UI pattern (essay1..essay5), provides meaningful trend without overwhelming chart.

4. **[Risk]** Phase 3: Circular dependency GradingModule ↔ TrackingModule — giải pháp nào?
   - Options: forwardRef (Recommended) | Shared service module | ModuleRef dynamic resolution
   - **Answer:** Event-based (consistent with Q1 — no circular dependency exists with events)
   - **Rationale:** Event pattern makes this question moot — no module import needed.

#### Confirmed Decisions
- Event-based trigger: EventEmitter2 — eliminates coupling
- Retry: 3 attempts, 5s delay on recompute failure
- Criteria chart: last 5 submissions per criteria
- Auth guard: `AuthGuard` (from `../auth/auth.guard`), NOT `ClerkAuthGuard`

#### Verification Results
- **Tier:** Full (6 phases)
- **Claims checked:** 12
- **Verified:** 11 | **Failed:** 1 | **Unverified:** 0

#### Failures
1. [Fact Checker] `ClerkAuthGuard` — not found. Actual: `AuthGuard` from `apps/api/src/auth/auth.guard.ts:12`

#### Action Items
- [x] Fix `ClerkAuthGuard` → `AuthGuard` in phase-02, phase-03
- [x] Update phase-03 architecture to event-based
- [x] Update phase-03 to include retry logic
- [x] Update phase-01 criteriaProgressItemSchema to use submissions array
- [x] Update phase-05 criteria chart description

#### Impact on Phases
- Phase 1: criteriaProgressItemSchema changed from `{current, previous}` to `{name, submissions[]}`
- Phase 2: Guard name fixed
- Phase 3: Major rewrite — event-based, retry, no GradingModule coupling
- Phase 5: Criteria chart renders last 5 submissions

### Whole-Plan Consistency Sweep
- Files reread: plan.md, phase-01 through phase-06
- Decision deltas checked: 4
- Reconciled stale references: 3 (ClerkAuthGuard×2, criteriaProgress shape)
- Unresolved contradictions: 0

## Red Team Review

### Session — 2026-06-01
**Findings:** 15 total (14 accepted, 1 rejected)
**Severity breakdown:** 1 Critical, 7 High, 6 Medium (+ 1 Medium rejected)

| # | Finding | Severity | Disposition | Applied To |
|---|---------|----------|-------------|------------|
| 1 | Division-by-zero in targetProgress (targetBand=4.0) | Critical | Accept | Phase 3 |
| 2 | Unbounded recompute — loads ALL grading_results | High | Accept | Phase 3 |
| 3 | Query options const vs function pattern mismatch | High | Accept | Phase 4 |
| 4 | Missing staleTime/retry on query options | Medium | Accept | Phase 4 |
| 5 | Race condition on concurrent recompute | High | Accept | Phase 3 |
| 6 | No mechanism to clear targetBand back to null | High | Accept | Phase 1, 2 |
| 7 | API response lacks `trend` field — UI loses trend arrows | High | Accept | Phase 1, 3 |
| 8 | criteriaProgress shape incompatible with Recharts | High | Accept | Phase 5 |
| 9 | useSuspenseQuery not used in project — no Suspense infra | High | Accept | Phase 5 |
| 10 | errorReduction undefined for 0-1 submissions | Medium | Accept | Phase 3 |
| 11 | No query invalidation after grading completes | Medium | Accept | Phase 5 |
| 12 | Zod validation pipe doesn't exist — use manual pattern | Medium | Accept | Phase 2 |
| 13 | IDOR: plan doesn't specify @UserId() decorator source | Medium | Accept | Phase 2, 3 |
| 14 | ErrorTracking.tsx over 200 lines — needs modularization | Medium | Reject | — |
| 15 | EventEmitterModule.forRoot() global assumption undocumented | Medium | Accept | Phase 3 |

**Rejection rationale (#14):** Replacing hardcoded data with query hook reduces net lines. Modularization during implementation if needed.

### Whole-Plan Consistency Sweep
- Files reread: plan.md, phase-01 through phase-06
- Decision deltas checked: 14
- Reconciled stale references: 8 (useSuspenseQuery→useQuery, const→function, added trend, nullable targetBand, projection, deduplication, @UserId, manual validation)
- Unresolved contradictions: 0
