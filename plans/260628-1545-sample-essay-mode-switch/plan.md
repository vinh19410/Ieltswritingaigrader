---
title: "Sample Essay Mode Switch on Submit Page"
description: "Toggle switch on the essay submission page to view a model answer in read-only mode, with automatic user-content restore on toggle off"
status: completed
priority: P2
branch: "develop"
tags: ["submit-page", "sample-essay", "ux"]
blockedBy: []
blocks: []
created: "2026-06-28T08:50:36.856Z"
createdBy: "ck:plan"
source: skill
---

# Sample Essay Mode Switch on Submit Page

## Overview

Add a toggle switch to `EssaySubmission` that lets users view an AI-generated model essay in read-only mode. On first use, `SampleEssayService` generates the essay with OpenAI and caches it in MongoDB (same lazy-generation pattern as `WritingGuideService`). Subsequent requests return the cached version. Switch is hidden in revision mode. Toggling off restores the user's draft snapshot.

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Contract & Backend](./phase-01-contract-backend.md) | Complete |
| 2 | [Frontend UI](./phase-02-frontend-ui.md) | Complete |

## Acceptance Criteria

- Switch visible only for real selected API questions; sample content comes from `GET /writing-questions/:id/sample-essay`
- Toggle ON: sections fill with sample content, inputs read-only, submit button disabled
- Toggle OFF: user's prior draft is restored from ref snapshot
- Question change resets switch to OFF
- Custom question (`/submit/custom`) has no switch

## Dependencies

- Phase 2 depends on Phase 1 (contract type must exist before frontend can use it)

## Validation Log

### Verification Results
- Claims checked: 8
- Verified: 8 | Failed: 0 | Unverified: 0
- Tier: Light (2 phases)
- `ui/switch.tsx` — EXISTS
- `writing-guide.service.ts` pattern — VERIFIED (lazy AI gen + MongoDB cache)
- `AiUsageLogService` — VERIFIED, injectable
- `sampleEssayQueryOptions` enabled:false pattern — VERIFIED (matches collocation pattern)
- i18n `submission` namespace — VERIFIED (en + vi both exist)
- `useQueryClient` import path in EssaySubmission — NOT imported yet, must be added in Phase 2
- `revise` search param in `submit.$questionId.tsx` — VERIFIED at line 126
- `Switch` import from `./ui/switch` — VERIFIED

### Validation Decisions (2026-06-28)
1. **Sample data source**: Lazy AI generation on first request, cached in MongoDB — same pattern as `WritingGuideService`. New `SampleEssayService` + `GET /writing-questions/:id/sample-essay` endpoint. `WritingQuestionResponse` contract unchanged.
2. **Revision mode**: Switch hidden when `?revise=true`. `isRevision` prop added to `EssaySubmission`.
3. **initialData cache gap**: Accepted. Switch appears after TanStack Query re-fetches detail (first navigation from list). No action needed.

### Whole-Plan Consistency Sweep
- plan.md overview updated to reflect lazy generation architecture
- phase-01 rewritten: new `SampleEssayService`, new contract file, no changes to `WritingQuestionResponse`
- phase-02 rewritten: fetch via `queryClient.fetchQuery`, `isRevision` prop, loading state
- No stale references to `sampleSections` in `WritingQuestionResponse` remain
- No contradictions found

### Completion Results (2026-06-28)
- Phase 1 complete: additive sample essay contract, lazy MongoDB-backed `SampleEssayService`, public endpoint, AI usage type, and focused service tests.
- Phase 2 complete: submit-page model-answer switch, lazy fetch, loading label, read-only model-answer view, draft restore, revision/custom/full-test/fallback hiding, and stale fetch guard.
- Verification passed: contracts build, API build, web typecheck, writing-question service tests, and root `pnpm run check`.
- Reviewer issues fixed: full-test Task 2 retry hiding, in-flight fetch race, exact fresh/cached backend section-id validation, and copyable read-only textareas.
