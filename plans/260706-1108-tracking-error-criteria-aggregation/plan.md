---
title: "Tracking Error Criteria Aggregation"
description: "Group /tracking error analysis into the 4 IELTS criteria using persisted inline-error criterion metadata."
status: completed
priority: P2
branch: "develop"
tags: [tracking, backend, frontend, contracts]
blockedBy: []
blocks: []
created: "2026-07-06T04:09:11.168Z"
createdBy: "ck:plan"
source: skill
---

# Tracking Error Criteria Aggregation

## Overview

Update `/tracking` so `Phân tích lỗi` is no longer a sprawling free-form category dashboard. The approved design groups error counts and trends into exactly 4 IELTS criteria using `errors.examples[].criterion`, while keeping `Theo tiêu chí` focused on band-score progress.

Brainstorm source: [tracking error criteria aggregation report](../reports/brainstorm-260706-1105-tracking-error-criteria-aggregation-report.md).

## Scope Challenge

- Existing code: API-backed tracking already exists through `GET /tracking/progress`, `TrackingStatsService`, `tracking-contracts.ts`, and `ErrorTracking.tsx`. Grading responses already persist per-example `criterion`.
- Minimum changes: extend tracking contract + aggregation, simplify the error tab UI, update copy, run focused tests/typecheck. No prompt change, no dashboard redesign.
- Complexity: expected 5-7 touched files, no new services, 3 phases. File-size risk exists for `ErrorTracking.tsx` (273 lines), so extract a small helper/component only if the implementation grows instead of shrinks.
- Selected mode: HOLD scope. Backend-first. No UI-only category guessing.

## Architecture

```text
grading_results.errors[].examples[].criterion
  -> TrackingStatsService.recompute()
  -> user_progress_stats.criterionErrorBreakdown
  -> GET /tracking/progress
  -> ErrorTracking "Phân tích lỗi"
```

Canonical criteria:

```ts
type TrackingCriterion =
  | "taskResponse"
  | "coherenceCohesion"
  | "lexicalResource"
  | "grammaticalRange";
```

Recommended response addition:

```ts
criterionErrorBreakdown: Array<{
  criterion: TrackingCriterion;
  count: number;
  percentage: number;
  trend: "up" | "down" | "stable";
  topCategories: Array<{ category: string; count: number }>;
}>;
```

Legacy rows without `criterion` must not crash. They should not be guessed into one of the 4 criteria. Prefer skipping them for the 4-card display while preserving existing `totalErrors` semantics from category/count if needed.

## Cross-Plan Dependencies

| Relationship | Plan | Status | Handling |
| --- | --- | --- | --- |
| Builds on | `260601-1629-tracking-page-real-data` | Plan file still `pending`, but infrastructure exists in code | Treat as historical/stale plan. Do not block this plan. Preserve existing tracking API/query patterns. |
| Builds on | `260704-1706-inline-errors-criterion-color-navigation` | completed | Reuse the strict `errors.examples[].criterion` contract as the source of truth. |
| Related | `260705-1836-grading-feedback-ux-enhancement` | pending | Both touch grading feedback contract/UI, but this plan only touches tracking contract/API/UI. Avoid modifying grading prompt or result UI. |

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Contract And Backend Aggregation](./phase-01-contract-and-backend-aggregation.md) | Pending |
| 2 | [Tracking UI Simplification](./phase-02-tracking-ui-simplification.md) | Pending |
| 3 | [Validation And Docs](./phase-03-validation-and-docs.md) | Pending |

## Dependencies

- Phase 2 depends on Phase 1 contract shape.
- Phase 3 depends on Phases 1 and 2.
- Implementation should preserve the existing `trackingProgressQueryOptions()` and `fetchTrackingProgress()` API read path.

## Acceptance Criteria

- [ ] `/tracking` error analysis displays exactly 4 IELTS criteria.
- [ ] `Phân phối lỗi` and `Danh mục lỗi` are no longer rendered as two separate sections.
- [ ] Error counts come from `errors.examples[].criterion`, not category-name guesses.
- [ ] `Theo tiêu chí` remains band-score progress by criterion.
- [ ] Empty/loading/error states still work.
- [ ] Legacy grading rows without criterion do not crash recompute or UI rendering.
- [ ] Focused API tests and root typecheck pass.

## Out Of Scope

- New time filters or task filters.
- New drill recommendation engine.
- Grading prompt changes.
- Result page redesign.
- Saved submission detail changes.
- Recomputing every user's existing stats through a migration script.

## Handoff

Recommended implementation command after review:

```bash
/ck:cook /Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/plans/260706-1108-tracking-error-criteria-aggregation/plan.md
```

## Open Questions

None.
