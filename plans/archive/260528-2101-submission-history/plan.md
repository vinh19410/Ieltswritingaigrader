---
title: "Submission History Feature"
description: "Users can view past essay submissions per question and globally, with full grading detail"
status: done
priority: P2
branch: "main"
tags: [feature, web, api, mongodb]
blockedBy: []
blocks: []
created: "2026-05-28T14:26:46.475Z"
createdBy: "ck:plan"
source: skill
---

# Submission History Feature

## Overview

Add submission history so authenticated users can review past essay attempts — both per-question (inline + dedicated page) and globally. Data already exists in `essays` + `grading_results` collections; this feature adds retrieval API endpoints, web routes, and navigation.

## Context

- Brainstorm report: `plans/reports/brainstorm-260528-2101-submission-history-feature-report.md`
- Existing data: `essays` (userId, content, question, task, type, wordCount, submittedAt) + `grading_results` (userId, essayId, overallBand, criteria scores, errors, gradedAt)
- Key change: add `questionId` to essay documents for efficient per-question filtering

## Phases

| Phase | Name | Status | Effort |
|-------|------|--------|--------|
| 1 | [Contracts & Shared Types](./phase-01-contracts-shared-types.md) | Done | 1h |
| 2 | [API Submissions Module](./phase-02-api-submissions-module.md) | Done | 3h |
| 3 | [Web Routes & Pages](./phase-03-web-routes-pages.md) | Done | 4h |
| 4 | [Inline Recent Attempts](./phase-04-inline-recent-attempts.md) | Done | 2h |
| 5 | [Navigation & Polish](./phase-05-navigation-polish.md) | Done | 1h |

## Dependencies

- Clerk auth (completed — `plans/260528-1249-clerk-auth-integration/`)
- AI grading feature (completed — `plans/260527-2105-ai-grading-feature/`)

## Validation Log

### Session 1 — 2026-05-28
**Trigger:** User requested `/ck:plan validate` before implementation
**Questions asked:** 4

#### Verification Results
- **Tier:** Full (5 phases)
- **Claims checked:** 12
- **Verified:** 12 | **Failed:** 0 | **Unverified:** 0

#### Questions & Answers

1. **[Architecture]** GradingResults component accepts `GradingResult` (`Omit<GradingResponse, "essay">`). How should submission detail view handle this?
   - Options: Pass API data directly (Recommended) | Refactor GradingResults | Create separate component
   - **Answer:** Pass API data directly, matching the same shape
   - **Rationale:** API detail endpoint returns data without essay field — same shape as `GradingResult`. No adapter needed.

2. **[Architecture]** Where should `questionId` come from when submitting an essay?
   - Options: URL param (Recommended) | Zustand store | Both
   - **Answer:** From URL param in submit route, passed through to API
   - **Rationale:** `$questionId` already in route params — single source of truth, no store dependency.

3. **[Scope]** For existing essays without `questionId`, should we include legacy text-match fallback or backfill?
   - Options: Text-match fallback only (Recommended) | Include backfill script | Skip legacy support entirely
   - **Answer:** Skip legacy support entirely
   - **Rationale:** Simplifies API significantly. Old submissions appear in global history but not per-question. Acceptable tradeoff for a new feature.

4. **[Scope]** What should `/submissions` show when user has zero submissions?
   - Options: Friendly empty state with CTA (Recommended) | Simple text | Redirect
   - **Answer:** Friendly empty state with CTA to browse questions
   - **Rationale:** Guides new users toward the core action.

#### Confirmed Decisions
- GradingResults reuse: pass data directly, no refactoring needed
- questionId source: URL route param `$questionId`
- Legacy data: skip entirely — no fallback, no backfill
- Empty state: CTA with link to /questions

#### Action Items
- [x] Remove text-match fallback from Phase 2 architecture + service
- [x] Update Phase 3 risk assessment (GradingResults compatibility verified)
- [x] Add empty state design to Phase 3
- [x] Note questionId source in Phase 1

#### Impact on Phases
- Phase 1: Added note that questionId sourced from URL param
- Phase 2: Removed legacy text-match fallback from architecture, service method, and risk assessment
- Phase 3: Updated architecture (confirmed GradingResults compatibility), added empty state to route, resolved risk

### Whole-Plan Consistency Sweep
- Files reread: plan.md, phase-01, phase-02, phase-03, phase-04, phase-05
- Decision deltas checked: 3 (legacy fallback removal, questionId source, empty state)
- Reconciled stale references: 2 (phase-02 architecture + risk)
- Unresolved contradictions: 0
