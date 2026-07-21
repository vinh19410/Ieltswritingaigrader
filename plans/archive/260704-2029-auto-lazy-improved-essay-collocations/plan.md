---
title: "Auto Lazy Improved Essay Collocations"
description: "Auto-load a cached improved essay after grading and highlight 10 rewrite-derived collocations without blocking the main result."
status: completed
priority: P2
branch: "develop"
tags: [feature, backend, frontend, api, grading]
blockedBy: []
blocks:
  - 260703-2114-results-rewrite-card-always-open
  - 260628-1940-grading-results-section-grid-redesign
created: "2026-07-04T13:48:57.046Z"
createdBy: "ck:plan"
source: skill
---

# Auto Lazy Improved Essay Collocations

## Overview

Implement the approved brainstorm direction from `plans/reports/brainstorm-260704-1939-auto-improved-essay-collocation-lazy-report.md`: render the normal grading result immediately, then auto-load `Bài viết cải thiện` below it from the existing rewrite endpoint path. The lazy response returns an improved essay plus exactly 10 collocations from that improved essay, and the UI highlights matched collocation phrases inside the rewrite.

Do not add rewrite/collocations to synchronous grading. Remove the old `Từ vựng đáng học` result section and stop requesting `vocabularyEnhancements` from the grading prompt for new grades. Hide `Phân tích từng đoạn văn` from `GradingResults` only; keep the stored data and backend contract compatible.

## Scope Challenge

- Existing code: `POST /grading/:submissionId/rewrite`, `GradingRewriteService`, cached `fullEssayRewrite`, shared `GradingResults`, saved submission replay, Full Test result panels, and TanStack Query are already available.
- Minimum change set: extend rewrite response, make rewrite generation zero-quota, persist collocations, auto-load section by `submissionId`, remove result-side vocabulary rendering, hide paragraph feedback in the shared result surface.
- Complexity: touches contracts, API prompt/service/persistence, quota guards, web API/query/UI helpers, and focused tests. Scope justified because all result surfaces share `GradingResults`.
- Selected mode: HOLD scope, short implementation plan. Research skipped because brainstorm report is approved and repo scan found the needed boundaries.

## Current Facts

| Area | Verified fact |
| --- | --- |
| Shared contract | `packages/contracts/src/grading-contracts.ts` already has optional `vocabularyEnhancements`, optional `fullEssayRewrite`, and `gradingRewriteResponseSchema` returning only `fullEssayRewrite`. |
| Rewrite endpoint | `apps/api/src/grading/grading.controller.ts` exposes `POST /grading/:submissionId/rewrite` behind `AuthGuard` + `TierAwareQuotaGuard`. |
| Quota | `QuotaCost(0)` is not viable today because `QuotaService.reserveSlots()` rejects `slotCount < 1`; zero-cost rewrite should remove the quota guard from that endpoint. |
| Rewrite service | `apps/api/src/grading/grading-rewrite.service.ts` returns cached `fullEssayRewrite` or calls OpenAI for plain text, then stores `fullEssayRewrite`. |
| Main grading prompt | `apps/api/src/grading/grading-prompt-builder.ts` still requests `vocabularyEnhancements`; new design should stop this. |
| Result UI | `apps/web/src/app/components/GradingResults.tsx` renders paragraph feedback, vocabulary enhancements, and rewrite section for normal, saved, and Full Test results. |
| Full Test | `apps/web/src/app/components/full-test-results.tsx` passes each task result through `GradingResults`, so one shared UI change covers Task 1 and Task 2. |

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Contracts And Data Shape](./phase-01-contracts-and-data-shape.md) | Pending |
| 2 | [Backend Lazy Rewrite Collocations](./phase-02-backend-lazy-rewrite-collocations.md) | Pending |
| 3 | [Results UI Auto Load](./phase-03-results-ui-auto-load.md) | Pending |
| 4 | [Validation And Docs](./phase-04-validation-and-docs.md) | Pending |

## Cross-Plan Dependencies

| Relationship | Plan | Handling |
| --- | --- | --- |
| Blocks | `260703-2114-results-rewrite-card-always-open` | This plan replaces the rewrite section with auto-load + collocation highlights. The older pending UI cleanup should not run first. |
| Blocks | `260628-1940-grading-results-section-grid-redesign` | That plan has verification pending for the shared result grid. Verify after this plan removes/hides result sections. |
| Related | `260702-1025-enrich-grading-vocabulary-rewrite-feedback` | Completed source of the current on-demand rewrite and vocabulary section. This plan intentionally supersedes the result vocabulary behavior. |
| Related | `260704-1706-inline-errors-criterion-color-navigation` | Completed shared `GradingResults` work; preserve inline error navigator behavior. |

## Acceptance Criteria

- Main score, criteria, inline errors, and result navigation render before improved essay generation starts.
- `Bài viết cải thiện` auto-loads when `submissionId` exists; no manual generate button by default.
- Normal result, saved submission detail, Full Test Task 1, and Full Test Task 2 use the shared lazy behavior.
- Rewrite endpoint does not consume or reserve daily grading quota.
- Lazy response returns `fullEssayRewrite` and exactly 10 collocations with `phrase`, `phonetic`, `meaningVi`.
- Cached rewrite/collocations replay from `grading_results` without another OpenAI call.
- Collocation phrases are visibly highlighted inside the improved essay when matched, and unmatched phrases still appear in the list.
- `Từ vựng đáng học` no longer appears in result UI.
- New synchronous grading prompt stops requesting `vocabularyEnhancements`.
- `Phân tích từng đoạn văn` no longer appears in result UI, but existing stored data and replay contracts remain compatible.
- Focused API/web tests and typechecks pass.

## Out Of Scope

- Deleting legacy `vocabularyEnhancements` schema or old saved-row compatibility.
- Deleting `paragraphFeedback` data, prompt support, persistence, or saved replay.
- Adding durable essay-history semantics beyond existing submission storage.
- Adding a separate collocation drill, spaced repetition flow, or payment-tier policy.
- Changing IELTS scoring, inline error matching, or grading calibration.

## Verification Commands

- `pnpm --filter @writebuddy/api test:grading`
- `pnpm --filter @writebuddy/api typecheck`
- `pnpm --filter @writebuddy/web typecheck`
- Contracts package compile script
- `pnpm run typecheck`
- `pnpm run check`

## Handoff

Recommended implementation command after review:

```bash
/ck:cook /Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/plans/260704-2029-auto-lazy-improved-essay-collocations/plan.md
```

Task hydration note: persistent phase files are the source of truth. Session task tools are not available in this Codex Desktop context.

## Open Questions

None.
